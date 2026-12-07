import { Router } from 'express';
import {
  createReading,
  deleteReading,
  editReading,
  listReadings
} from '../controllers/readings.controller';

const router = Router();

router.get('/', listReadings);
router.post('/', createReading);
router.put('/:id', editReading);
router.delete('/:id', deleteReading);

export default router;
