import { Router } from 'express';
import { parseDiagramPdf, previewDiagramImport } from '../controllers/diagram-import.controller';

const router = Router();

router.post('/preview', parseDiagramPdf, previewDiagramImport);

export default router;
