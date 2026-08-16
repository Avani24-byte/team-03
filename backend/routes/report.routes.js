const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const {
  getReports,
  generateReport,
  deleteReport,
  getDashboardStats,
} = require('../controllers/report.controller');

router.get('/', authMiddleware, getReports);
router.post('/', authMiddleware, authorizeRoles('Administrator', 'Project Manager'), generateReport);
router.delete('/:id', authMiddleware, authorizeRoles('Administrator', 'Project Manager'), deleteReport);
router.get('/dashboard-stats/:projectId', authMiddleware, getDashboardStats);

module.exports = router;