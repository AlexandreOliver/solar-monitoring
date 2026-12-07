import { Router } from 'express';
import {
  activatePlant,
  createPlant,
  listPlants,
  updatePlant
} from '../controllers/plants.controller';

const router = Router();

router.get('/', listPlants);
router.post('/', createPlant);
router.put('/:id', updatePlant);
router.patch('/:id/activate', activatePlant);

export default router;
