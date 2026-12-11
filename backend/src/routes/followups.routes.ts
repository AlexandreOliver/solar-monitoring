import { Router } from 'express';
import {
  changeFollowupStatus,
  createFollowupAction,
  getFollowup,
  listFollowups
} from '../controllers/followups.controller';

const router = Router();

router.get('/', listFollowups);
router.get('/:id', getFollowup);
router.post('/:id/actions', createFollowupAction);
router.patch('/:id/status', changeFollowupStatus);

export default router;
