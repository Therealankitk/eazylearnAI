import express from 'express';
import { body, param } from 'express-validator';
import { getFolders, createFolder, updateFolder, deleteFolder } from '../controllers/folderController.js';
import protect from '../middleware/auth.js';
import validate from '../middleware/validate.js';

const router = express.Router();
router.use(protect);

const nameRule = () => body('name').trim().isLength({ min: 1, max: 60 }).withMessage('Folder name must be 1–60 characters');
const colorRule = () => body('color').matches(/^#[0-9A-Fa-f]{6}$/).withMessage('Pick a valid colour');

router.get('/', getFolders);
router.post('/', [nameRule(), colorRule().optional()], validate, createFolder);
router.put('/:id', [param('id').isMongoId(), nameRule().optional(), colorRule().optional()], validate, updateFolder);
router.delete('/:id', [param('id').isMongoId()], validate, deleteFolder);

export default router;
