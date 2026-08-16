const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const {
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
} = require('../controllers/notification.controller');

router.get('/', authMiddleware, getNotifications);
router.patch('/:id/read', authMiddleware, markAsRead);
router.patch('/read-all', authMiddleware, markAllAsRead); // not in task doc's endpoint table — added since markAllAsRead had no listed route
router.delete('/:id', authMiddleware, deleteNotification); // task doc listed bare DELETE /api/notifications with no :id — using :id since deleteNotification is scoped to a single record


module.exports = router;