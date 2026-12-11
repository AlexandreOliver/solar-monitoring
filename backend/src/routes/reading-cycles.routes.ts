import { Router } from 'express';
import {
  completeReadingCycleHandler,
  createReadingCycleHandler,
  listReadingCycles
} from '../controllers/reading-cycles.controller';

const router = Router();

router.get('/', listReadingCycles);
router.post('/', createReadingCycleHandler);
router.patch('/:id/complete', completeReadingCycleHandler);

export default router;
