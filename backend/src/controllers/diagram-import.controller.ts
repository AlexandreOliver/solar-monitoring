import express, { Request, Response } from 'express';
import { DiagramTextNotFoundError, previewDiagramPdf } from '../domain/diagram-import';

const pdfBodyParser = express.raw({ type: 'application/pdf', limit: '10mb' });

export function parseDiagramPdf(req: Request, res: Response, next: express.NextFunction) {
  if (!req.is('application/pdf')) {
    return res.status(415).json({ error: 'Envie um arquivo PDF.' });
  }

  pdfBodyParser(req, res, (error?: unknown) => {
    if (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'type' in error &&
        error.type === 'entity.too.large'
      ) {
        return res.status(413).json({ error: 'O PDF deve ter no máximo 10 MB.' });
      }
      return res.status(400).json({ error: 'Não foi possível receber o arquivo PDF.' });
    }
    return next();
  });
}

export async function previewDiagramImport(req: Request, res: Response) {
  if (!Buffer.isBuffer(req.body) || req.body.length < 5 || req.body.subarray(0, 5).toString() !== '%PDF-') {
    return res.status(400).json({ error: 'O arquivo enviado não é um PDF válido.' });
  }

  try {
    return res.json(await previewDiagramPdf(req.body));
  } catch (error) {
    if (error instanceof DiagramTextNotFoundError) {
      return res.status(422).json({ error: error.message, code: 'NO_SEARCHABLE_TEXT' });
    }
    console.error(error);
    return res.status(422).json({
      error: 'Não foi possível ler este PDF. Confira o arquivo e tente novamente.'
    });
  }
}
