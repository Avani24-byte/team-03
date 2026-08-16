const mongoose = require('mongoose');
const Report = require('../models/report');
const Expense = require('../models/expense');
const Attendance = require('../models/attendance');
const Inventory = require('../models/inventory');
const Milestone = require('../models/milestone');

// ---------- Aggregation helpers ----------
// Each returns a plain object of computed metrics for one project.
// Exported separately so both generateReport and dashboard-stats can reuse them.

const getBudgetSpent = async (projectId) => {
  const result = await Expense.aggregate([
    { $match: { projectId: new mongoose.Types.ObjectId(projectId) } },
    { $group: { _id: null, totalSpent: { $sum: '$amount' }, expenseCount: { $sum: 1 } } },
  ]);
  return result[0]
    ? { totalSpent: result[0].totalSpent, expenseCount: result[0].expenseCount }
    : { totalSpent: 0, expenseCount: 0 };
};

const getWorkforceAttendance = async (projectId, startDate, endDate) => {
  const match = { projectId: new mongoose.Types.ObjectId(projectId) };
  if (startDate || endDate) {
    match.date = {};
    if (startDate) match.date.$gte = new Date(startDate);
    if (endDate) match.date.$lte = new Date(endDate);
  }

  const result = await Attendance.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
      },
    },
  ]);

  const byStatus = result.reduce((acc, r) => ({ ...acc, [r._id]: r.count }), {});
  const totalRecords = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
  const presentCount = (byStatus['Present'] || 0) + (byStatus['Half Day'] || 0);
  const attendanceRate = totalRecords > 0 ? Math.round((presentCount / totalRecords) * 100) : 0;

  return { totalRecords, byStatus, attendanceRate };
};

const getMaterialConsumption = async (projectId) => {
  // NOTE: Inventory only stores current quantity, not a consumption history/log.
  // This reports current stock snapshot per item, not actual usage over time.
  // Flag to Austin/Aravind if true consumption tracking (a usage log) is needed later.
  const items = await Inventory.aggregate([
    { $match: { projectId: new mongoose.Types.ObjectId(projectId) } },
    {
      $project: {
        itemName: 1,
        quantity: 1,
        reorderLevel: 1,
        unit: 1,
        belowReorderLevel: { $lte: ['$quantity', '$reorderLevel'] },
      },
    },
  ]);
  return { items, lowStockCount: items.filter((i) => i.belowReorderLevel).length };
};

const getProjectProgress = async (projectId) => {
  const result = await Milestone.aggregate([
    { $match: { projectId: new mongoose.Types.ObjectId(projectId) } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const byStatus = result.reduce((acc, r) => ({ ...acc, [r._id]: r.count }), {});
  const total = Object.values(byStatus).reduce((sum, n) => sum + n, 0);
  const completed = byStatus['Completed'] || 0;
  const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, byStatus, progressPercent };
};

// ---------- Controllers ----------

const getReports = async (req, res) => {
  try {
    const { projectId } = req.query;
    const filter = projectId ? { project: projectId } : {};
    const reports = await Report.find(filter)
      .populate('project')
      .populate('generatedBy', '-password')
      .sort({ createdAt: -1 });
    res.status(200).json(reports);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const generateReport = async (req, res) => {
  try {
    const { project, title, reportType, startDate, endDate } = req.body;

    if (!project) {
      return res.status(400).json({ message: 'project is required to generate a report' });
    }

    const [budget, workforce, inventory, progress] = await Promise.all([
      getBudgetSpent(project),
      getWorkforceAttendance(project, startDate, endDate),
      getMaterialConsumption(project),
      getProjectProgress(project),
    ]);

    const report = await Report.create({
      title: title || 'Project Status Report',
      reportType: reportType || 'PROJECT_STATUS',
      project,
      generatedBy: req.user.id,
      parameters: { budget, workforce, inventory, progress, startDate, endDate },
    });

    res.status(201).json(report);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

const deleteReport = async (req, res) => {
  try {
    const deleted = await Report.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Report not found' });
    }
    res.status(200).json({ message: 'Report deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Live dashboard numbers, computed on demand — NOT saved as a Report record.
// Matches the analytics doc's GET /api/reports/dashboard-stats/:projectId spec.
const getDashboardStats = async (req, res) => {
  try {
    const { projectId } = req.params;

    const [budget, workforce, inventory, progress] = await Promise.all([
      getBudgetSpent(projectId),
      getWorkforceAttendance(projectId),
      getMaterialConsumption(projectId),
      getProjectProgress(projectId),
    ]);

    res.status(200).json({ budget, workforce, inventory, progress });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  getReports,
  generateReport,
  deleteReport,
  getDashboardStats,
};