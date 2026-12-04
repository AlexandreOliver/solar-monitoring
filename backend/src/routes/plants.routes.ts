import { Router } from 'express';
import { activatePlant, createPlant, listPlants } from '../controllers/plants.controller';

const router = Router();

router.get('/', listPlants);
router.post('/', createPlant);
router.patch('/:id/activate', activatePlant);

export default router;
