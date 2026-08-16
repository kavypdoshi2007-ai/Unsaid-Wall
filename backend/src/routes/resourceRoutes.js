const express = require('express');
const router = express.Router();
const prisma = require('../config/db');

// Import existing middlewares
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');

// GET /api/resources - Get all resources (with search and category filters)
router.get('/', async (req, res) => {
    const { category, search } = req.query;

    try {
        const resources = await prisma.resource.findMany({
            where: {
                AND: [
                    category ? { category: category } : {},
                    search ? {
                        OR: [
                            { title: { contains: search, mode: 'insensitive' } },
                            { description: { contains: search, mode: 'insensitive' } }
                        ]
                    } : {}
                ]
            },
            orderBy: [
                { is_pinned: 'desc' },
                { created_at: 'desc' }
            ]
        });

        return res.json(resources);
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Failed to retrieve resources." });
    }
});

// GET /api/resources/:id - Get a single resource by ID (Fixes 404 on direct page refresh/share link)
router.get('/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const resource = await prisma.resource.findUnique({
            where: { id: id }
        });

        if (!resource) {
            return res.status(404).json({ error: "Resource not found." });
        }

        return res.json(resource);
    } catch (error) {
        console.error("Error retrieving resource:", error);
        return res.status(500).json({ error: "Failed to retrieve resource details." });
    }
});

// POST /api/resources - Upload new resource
router.post('/', authMiddleware, roleMiddleware(['coach', 'admin']), async (req, res) => {
    const { title, description, type, url, content, category, is_pinned } = req.body;
    const creatorId = req.userData.id; 

    if (!title || !type || !category) {
        return res.status(400).json({ error: "Title, type, and category are required fields." });
    }

    try {
        const newResource = await prisma.resource.create({
            data: {
                title,
                description,
                type,
                url,
                content,
                category,
                is_pinned: is_pinned || false,
                creator_id: creatorId
            }
        });

        return res.status(201).json({ message: "Resource uploaded successfully!", resource: newResource });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Failed to upload resource." });
    }
});

module.exports = router;