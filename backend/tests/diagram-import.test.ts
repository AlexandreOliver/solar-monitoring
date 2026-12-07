import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DiagramTextNotFoundError,
  extractDiagramFields
} from '../src/domain/diagram-import';

test('extracts customer, inverter details and DC capacity from diagram text', () => {
  const preview = extractDiagramFields(`
    POTÊNCIA TOTAL: 3,15 kWp
    INVERSOR
    SOFAR
    3,3KTL2-G3
    Pot max: 3,3 kW
    CLIENTE:
    GERSON RESPLANDES CIRQUEIRA
  `);

  assert.deepEqual(preview, {
    client_name: 'GERSON RESPLANDES CIRQUEIRA',
    inverters: [
      {
        manufacturer: 'SOFAR',
        model: '3,3KTL2-G3',
        dc_capacity_kwp: 3.15
      }
    ]
  });
});

test('does not split one total DC capacity across multiple inverters', () => {
  const preview = extractDiagramFields(`
    POTÊNCIA TOTAL: 7,5 kWp
    INVERSOR
    Marca A
    Modelo A
    INVERSOR
    Marca B
    Modelo B
  `);

  assert.deepEqual(
    preview.inverters.map((inverter) => inverter.dc_capacity_kwp),
    [null, null]
  );
});

test('rejects documents without searchable text', () => {
  assert.throws(() => extractDiagramFields(' \n\t '), DiagramTextNotFoundError);
});
