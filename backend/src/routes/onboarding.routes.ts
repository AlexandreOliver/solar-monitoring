import { Router } from 'express';
import { createPlantOnboardingHandler } from '../controllers/onboarding.controller';

const router = Router();

router.post('/', createPlantOnboardingHandler);

export default router;
