// Execute manual e cuidadosamente no mongosh, depois de um backup.
// Uso: mongosh "$MONGODB_URI" docs/migrate-participantes-planejamento.mongosh.js

const participantes = db.getCollection("participantes");
const planejamentos = db.getCollection("planejamentos");

// Normaliza somente strings que sejam ObjectIds válidos; valores inválidos ficam
// intactos para investigação, em vez de serem silenciosamente perdidos.
participantes.find({ planejamentoId: { $type: "string" } }).forEach((participante) => {
  if (ObjectId.isValid(participante.planejamentoId)) {
    participantes.updateOne(
      { _id: participante._id },
      { $set: { planejamentoId: ObjectId(participante.planejamentoId) } }
    );
  } else {
    print(`planejamentoId inválido em participante ${participante._id}: ${participante.planejamentoId}`);
  }
});

// A coleção de participantes passa a ser a fonte canônica. A ordenação replica
// o resolvedor: createdAt e, em empate, _id.
planejamentos.find({}).forEach((planejamento) => {
  const ids = participantes.find({ planejamentoId: planejamento._id })
    .sort({ createdAt: 1, _id: 1 })
    .map((participante) => participante._id.toString());
  planejamentos.updateOne({ _id: planejamento._id }, { $set: { participantesIds: ids } });
});
