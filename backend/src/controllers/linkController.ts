import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Link } from '../model/link';
import { User } from '../model/profiles';

const authenticatedUser = async (req: Request) => {
  const actorId = (req.user as any)?.id;
  if (typeof actorId !== 'number') return null;
  return User.findOne({ id: actorId }).select('_id id');
};

export const createLink = async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await authenticatedUser(req);
    if (!actor) { res.status(401).json({ message: 'Authentication required.' }); return; }
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!title || title.length > 512 || !url || url.length > 4096) {
      res.status(400).json({ message: 'A valid link title and URL are required.' }); return;
    }
    const maxOrderLink = await Link.findOne({ userId: actor._id }).sort({ order: -1 }).select('order');
    const newLink = await Link.create({ userId: actor._id, title, url, order: (maxOrderLink?.order || 0) + 1 });
    res.status(201).json({ message: 'Link created successfully', link: newLink });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const getLinks = async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await authenticatedUser(req);
    if (!actor) { res.status(401).json({ message: 'Authentication required.' }); return; }
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId) || String(actor._id) !== userId) {
      res.status(403).json({ message: 'You can only access your own dashboard links.' }); return;
    }
    const links = await Link.find({ userId: actor._id }).sort({ order: 1 });
    res.status(200).json(links);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const updateLink = async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await authenticatedUser(req);
    if (!actor) { res.status(401).json({ message: 'Authentication required.' }); return; }
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ message: 'Link not found.' }); return; }
    const update: { title?: string; url?: string; updatedAt: Date } = { updatedAt: new Date() };
    if (typeof req.body?.title === 'string') update.title = req.body.title.trim();
    if (typeof req.body?.url === 'string') update.url = req.body.url.trim();
    if ((update.title !== undefined && (!update.title || update.title.length > 512)) ||
        (update.url !== undefined && (!update.url || update.url.length > 4096))) {
      res.status(400).json({ message: 'Invalid link title or URL.' }); return;
    }
    const updatedLink = await Link.findOneAndUpdate(
      { _id: req.params.id, userId: actor._id }, update, { new: true, runValidators: true }
    );
    if (!updatedLink) { res.status(404).json({ message: 'Link not found.' }); return; }
    res.status(200).json({ message: 'Link updated successfully', link: updatedLink });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const deleteLink = async (req: Request, res: Response): Promise<void> => {
  try {
    const actor = await authenticatedUser(req);
    if (!actor) { res.status(401).json({ message: 'Authentication required.' }); return; }
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ message: 'Link not found.' }); return; }
    const deletedLink = await Link.findOneAndDelete({ _id: req.params.id, userId: actor._id });
    if (!deletedLink) { res.status(404).json({ message: 'Link not found.' }); return; }
    res.status(200).json({ message: 'Link deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const reorderLinks = async (req: Request, res: Response): Promise<void> => {
  const session = await mongoose.startSession();
  try {
    const actor = await authenticatedUser(req);
    if (!actor) { res.status(401).json({ message: 'Authentication required.' }); return; }
    if (!mongoose.isValidObjectId(req.params.userId) || String(actor._id) !== req.params.userId) {
      res.status(403).json({ message: 'You can only reorder your own links.' }); return;
    }
    const { linkIds } = req.body || {};
    if (!Array.isArray(linkIds) || linkIds.length > 100 || linkIds.some((id: unknown) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
      res.status(400).json({ message: 'Invalid link order.' }); return;
    }
    const ownedCount = await Link.countDocuments({ _id: { $in: linkIds }, userId: actor._id });
    if (ownedCount !== linkIds.length || new Set(linkIds).size !== linkIds.length) {
      res.status(403).json({ message: 'You can only reorder your own links.' }); return;
    }
    await session.withTransaction(async () => {
      for (let index = 0; index < linkIds.length; index++) {
        await Link.updateOne({ _id: linkIds[index], userId: actor._id }, { $set: { order: index + 1 } }, { session });
      }
    });
    res.status(200).json({ message: 'Links reordered successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  } finally {
    await session.endSession();
  }
};
