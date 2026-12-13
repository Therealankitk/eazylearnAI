import mongoose from 'mongoose';
import Folder from '../models/folder.js';
import Document from '../models/document.js';
import { logActivity } from '../utils/activity.js';
import { notFound } from '../utils/appError.js';

// @route GET /api/folders
export const getFolders = async (req, res, next) => {
  try {
    const folders = await Folder.aggregate([
      { $match: { userId: new mongoose.Types.ObjectId(req.user._id) } },
      {
        $lookup: {
          from: 'documents',
          let: { fid: '$_id' },
          pipeline: [{ $match: { $expr: { $eq: ['$folderId', '$$fid'] } } }, { $project: { fileSize: 1, lastAccessed: 1 } }],
          as: 'docs',
        },
      },
      {
        $addFields: {
          documentCount: { $size: '$docs' },
          totalSize: { $sum: '$docs.fileSize' },
          lastUsed: { $max: '$docs.lastAccessed' },
        },
      },
      { $project: { docs: 0 } },
      { $sort: { name: 1 } },
    ]).collation({ locale: 'en', strength: 2 });

    res.status(200).json({ success: true, count: folders.length, data: folders });
  } catch (error) {
    next(error);
  }
};

// @route POST /api/folders
export const createFolder = async (req, res, next) => {
  try {
    const folder = await Folder.create({ userId: req.user._id, name: req.body.name, color: req.body.color });
    await logActivity(req.user._id, 'folder_created', { title: `Created folder "${folder.name}"`, folderId: folder._id });
    res.status(201).json({
      success: true,
      data: { ...folder.toObject(), documentCount: 0, totalSize: 0 },
      message: 'Folder created',
    });
  } catch (error) {
    next(error);
  }
};

// @route PUT /api/folders/:id
export const updateFolder = async (req, res, next) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, userId: req.user._id });
    if (!folder) throw notFound('Folder');
    if (req.body.name !== undefined) folder.name = req.body.name;
    if (req.body.color !== undefined) folder.color = req.body.color;
    await folder.save();
    res.status(200).json({ success: true, data: folder, message: 'Folder updated' });
  } catch (error) {
    next(error);
  }
};

// @route DELETE /api/folders/:id — documents inside move back to the root.
export const deleteFolder = async (req, res, next) => {
  try {
    const folder = await Folder.findOne({ _id: req.params.id, userId: req.user._id });
    if (!folder) throw notFound('Folder');
    const { modifiedCount } = await Document.updateMany({ folderId: folder._id, userId: req.user._id }, { folderId: null });
    await folder.deleteOne();
    res.status(200).json({
      success: true,
      message: modifiedCount ? `Folder deleted. ${modifiedCount} document(s) moved to All documents.` : 'Folder deleted',
    });
  } catch (error) {
    next(error);
  }
};
