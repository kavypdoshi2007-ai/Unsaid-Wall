// src/routes/postRoutes.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');
const postController = require('../controllers/postController');

router.get('/', authorize(['guest', 'user', 'coach', 'admin']), postController.getFeed);

router.get('/username', authMiddleware, authorize(['user']), postController.getPreviewUsername);

router.get('/admin/all', authMiddleware, authorize(['admin']), postController.getAllPosts);

router.post('/', authMiddleware, authorize(['user']), postController.createPost);

router.post('/:postId/comments', authMiddleware, authorize(['coach']), postController.addComment);

router.get('/moderation-queue',authMiddleware, authorize(['coach','admin']),postController.getFlaggedPost);

router.patch('/:postId/moderate', authMiddleware, authorize(['admin']), postController.updatePostVisibility);

module.exports = router;