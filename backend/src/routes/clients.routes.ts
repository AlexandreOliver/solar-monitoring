import { Router } from 'express';
import { createClient, deleteClient, listClients } from '../controllers/clients.controller';

const router = Router();

router.get('/', listClients);
router.post('/', createClient);
router.delete('/:id', deleteClient);

export default router;
