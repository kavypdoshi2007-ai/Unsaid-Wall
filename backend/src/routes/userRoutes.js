// src/routes/userRoutes.js
const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');
const authorize = require('../middleware/roleMiddleware');

router.get('/', authMiddleware, authorize(['admin']), userController.getAllUsers);

router.get('/me', authMiddleware, (req, res, next) => {
    const userId = req.userData?.id || req.user?.id;
    if (!userId) {
        return res.status(401).json({ error: "Unauthorized access: Invalid user token session." });
    }
    
    // Inject the authenticated context token parameters safely down the execution pipeline
    req.params = { ...req.params, id: userId }; 
    return userController.getUserById(req, res, next);
});

router.get('/:id', authMiddleware, userController.getUserById);
router.put('/:id', authMiddleware, userController.updateUser);
router.delete('/:id', authMiddleware, userController.deleteUser);

router.patch('/:id/ban', authMiddleware, authorize(['admin']), userController.banUser);

router.post('/login', userController.loginUser);
router.post('/register', userController.registerUser);
router.post('/logout', userController.logoutUser);

router.get('/:id/posts', authMiddleware, authorize(['admin', 'coach', 'user']), userController.getUserPosts);

module.exports = router;