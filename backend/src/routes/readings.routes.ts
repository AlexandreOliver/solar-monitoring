import { Router } from 'express';
import {
  createReading,
  deleteReading,
  editReading,
  listReadingSchedule,
  listReadings
} from '../controllers/readings.controller';

const router = Router();

router.get('/schedule', listReadingSchedule);
router.get('/', listReadings);
router.post('/', createReading);
router.put('/:id', editReading);
router.delete('/:id', deleteReading);

export default router;
