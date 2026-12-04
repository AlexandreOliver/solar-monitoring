import { Router } from 'express';
import {
  changeInverterStatus,
  createInverter,
  listInverters
} from '../controllers/inverters.controller';

const router = Router();

router.get('/', listInverters);
router.post('/', createInverter);
router.patch('/:id/status', changeInverterStatus);

export default router;
