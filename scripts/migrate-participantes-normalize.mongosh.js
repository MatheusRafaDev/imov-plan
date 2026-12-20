// Execute manually with mongosh only after backup and validation in staging.
// This file is intentionally not invoked by the application or deployment scripts.
// Usage: mongosh "<connection-string>/<database>" scripts/migrate-participantes-normalize.mongosh.js

const collection = db.getCollection("participantes");
const numericFields = ["rendaMensal", "rendaComplementar", "gastosMensais", "sobraMensal", "aporteMensal", "valorAtual"];
const fontesValidas = ["Poupanca", "ContaCorrente", "RendaFixa", "RendaVariavel", "Investimento", "Outros"];
const fontePorNumero = ["Poupanca", "ContaCorrente", "RendaFixa", "RendaVariavel", "Investimento", "Outros"];
const isNumericBson = (value) =>
  typeof value === "number" || ["Int32", "Long", "Double", "Decimal128"].includes(value?._bsontype);
const toDecimal128 = (value) => Decimal128.fromString(value.toString());

let normalized = 0;
let requiresReview = 0;

collection.find({}).forEach((doc) => {
  const set = {};
  const problems = [];

  if (typeof doc.planejamentoId === "string") {
    if (ObjectId.isValid(doc.planejamentoId)) set.planejamentoId = ObjectId(doc.planejamentoId);
    else problems.push("planejamentoId string is not an ObjectId");
  } else if (!(doc.planejamentoId instanceof ObjectId)) {
    problems.push("planejamentoId is missing or has an unsupported BSON type");
  }

  for (const field of numericFields) {
    if (doc[field] === null || doc[field] === undefined || doc[field] instanceof Decimal128) continue;
    if (isNumericBson(doc[field])) {
      set[field] = toDecimal128(doc[field]);
    } else {
      problems.push(`${field} has an unsupported BSON type`);
    }
  }

  if (doc.patrimonioInicial !== undefined && doc.patrimonioInicial !== null) {
    if (typeof doc.patrimonioInicial !== "object" || Array.isArray(doc.patrimonioInicial)) {
      problems.push("patrimonioInicial is not a document");
    } else {
      const patrimonio = { ...doc.patrimonioInicial };
      if (patrimonio.valor !== undefined && patrimonio.valor !== null && !(patrimonio.valor instanceof Decimal128)) {
        if (isNumericBson(patrimonio.valor)) patrimonio.valor = toDecimal128(patrimonio.valor);
        else problems.push("patrimonioInicial.valor has an unsupported BSON type");
      }
      if (isNumericBson(patrimonio.fonte) && fontePorNumero[Number(patrimonio.fonte)]) patrimonio.fonte = fontePorNumero[Number(patrimonio.fonte)];
      if (patrimonio.fonte !== undefined && !fontesValidas.includes(patrimonio.fonte)) problems.push(`unexpected patrimonioInicial.fonte: ${patrimonio.fonte}`);
      set.patrimonioInicial = patrimonio;
    }
  }

  if (problems.length) {
    requiresReview++;
    printjson({ _id: doc._id, action: "not changed", problems });
    return;
  }
  if (Object.keys(set).length) {
    collection.updateOne({ _id: doc._id }, { $set: set });
    normalized++;
  }
});

printjson({ normalized, requiresReview });
