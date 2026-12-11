import { db } from '../database';
import { ClientRecord } from '../../domain/monitoring';

export function findAllClients(query?: string): ClientRecord[] {
  const normalizedQuery = query?.trim();
  if (!normalizedQuery) {
    return db.prepare(`
      SELECT id, name, document_type, document_number, created_at
      FROM clients
      ORDER BY name COLLATE NOCASE ASC
    `).all() as ClientRecord[];
  }

  const documentQuery = normalizedQuery
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
  const namePattern = `%${normalizedQuery.toLowerCase()}%`;
  const documentPattern = `%${documentQuery}%`;

  return db.prepare(`
    SELECT id, name, document_type, document_number, created_at
    FROM clients
    WHERE LOWER(name) LIKE ? COLLATE NOCASE
      OR UPPER(document_number) LIKE ?
    ORDER BY name COLLATE NOCASE ASC
  `).all(namePattern, documentPattern) as ClientRecord[];
}

export function findClientById(id: number): ClientRecord | undefined {
  return db.prepare(`
    SELECT id, name, document_type, document_number, created_at
    FROM clients WHERE id = ?
  `).get(id) as ClientRecord | undefined;
}

export function insertClient(input: {
  name: string;
  document_type: 'CPF' | 'CNPJ';
  document_number: string;
}): ClientRecord {
  const result = db.prepare(`
    INSERT INTO clients (name, document_type, document_number) VALUES (?, ?, ?)
  `).run(input.name, input.document_type, input.document_number);
  return db.prepare(`
    SELECT id, name, document_type, document_number, created_at
    FROM clients WHERE id = ?
  `).get(result.lastInsertRowid) as ClientRecord;
}

export function updateClient(input: {
  id: number;
  name: string;
  document_type: 'CPF' | 'CNPJ';
  document_number: string;
}): ClientRecord | undefined {
  db.prepare(`
    UPDATE clients
    SET name = ?, document_type = ?, document_number = ?
    WHERE id = ?
  `).run(input.name, input.document_type, input.document_number, input.id);
  return findClientById(input.id);
}

export function deleteClientById(id: number): number {
  return db.prepare('DELETE FROM clients WHERE id = ?').run(id).changes;
}
