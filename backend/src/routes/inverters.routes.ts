import { Router } from 'express';
import {
  changeInverterStatus,
  createInverter,
  editInverter,
  listInverters
} from '../controllers/inverters.controller';

const router = Router();

router.get('/', listInverters);
router.post('/', createInverter);
router.put('/:id', editInverter);
router.patch('/:id/status', changeInverterStatus);

export default router;
