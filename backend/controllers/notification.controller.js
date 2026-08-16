const Notification = require('../models/notification');

const getNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ recipient: req.user.id })
      .populate('sender', '-password')
      .sort({ createdAt: -1 });
    res.status(200).json(notifications);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const markAsRead = async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipient: req.user.id }, // scoped to the logged-in user, can't mark someone else's notification read
      { isRead: true },
      { returnDocument: 'after', runValidators: true }
    );

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    res.status(200).json(notification);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

const markAllAsRead = async (req, res) => {
  try {
    const result = await Notification.updateMany(
      { recipient: req.user.id, isRead: false },
      { isRead: true }
    );
    res.status(200).json({
      message: 'All notifications marked as read',
      modifiedCount: result.modifiedCount,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteNotification = async (req, res) => {
  try {
    const notification = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipient: req.user.id, // scoped so users can only delete their own notifications
    });

    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    res.status(200).json({ message: 'Notification deleted successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------- Event trigger helper (Task 1's "critical" requirement) ----------
// Call this from other controllers, e.g.:
//   const { createNotification } = require('../controllers/notification.controller');
//   await createNotification({ recipient: po.requestedBy, type: 'ALERT', message: '...', linkUrl: `/procurements/${po._id}` });
const createNotification = async ({ recipient, sender, type = 'INFO', message, linkUrl }) => {
  try {
    return await Notification.create({ recipient, sender, type, message, linkUrl });
  } catch (err) {
    // Don't let a notification failure break the calling operation (e.g. approving a PO
    // should still succeed even if the notification write fails) — log and swallow.
    console.error('Failed to create notification:', err.message);
    return null;
  }
};

module.exports = {
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  createNotification,
};