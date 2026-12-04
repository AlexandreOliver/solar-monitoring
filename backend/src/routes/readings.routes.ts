import { Router } from 'express';
import {
  createReading,
  deleteReading,
  listReadings
} from '../controllers/readings.controller';

const router = Router();

router.get('/', listReadings);
router.post('/', createReading);
router.delete('/:id', deleteReading);

export default router;
