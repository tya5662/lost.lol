import { Router } from 'express';
import { createLink, getLinks, updateLink, deleteLink, reorderLinks } from '../controllers/linkController';
import { isAuthenticated } from '../middleware/auth';

const router = Router();

// Dashboard link access is private; public profile links are served by /api/users/:username.
router.post('/', isAuthenticated, createLink);
router.get('/user/:userId', isAuthenticated, getLinks);
router.put('/:id', isAuthenticated, updateLink);
router.delete('/:id', isAuthenticated, deleteLink);
router.put('/reorder/:userId', isAuthenticated, reorderLinks);

export default router;
