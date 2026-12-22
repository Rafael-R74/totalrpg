import type { Server, Socket } from 'socket.io';
import { getSocketUserId } from './adminTelemetryService';
import { prisma } from './prisma';

/** Eventos que não falam com a sala de uma mesa: cada um confere o próprio token. */
const EVENTS_WITHOUT_ROOM = new Set(['presence:update', 'admin:watch']);

/** Sala pessoal, para rolar dados com a ficha fora de uma mesa. */
const vaultRoom = (userId: string) => `vault-${userId}`;

/** Entram na sala o mestre, quem tem personagem na mesa e o admin (mesma regra de GET /characters/:id). */
async function canAccessRoom(userId: string, room: string): Promise<boolean> {
  if (room === vaultRoom(userId)) return true;
  const campaign = await prisma.campaign.findUnique({
    where: { id: room },
    select: {
      dmId: true,
      characters: { where: { ownerId: userId }, select: { id: true }, take: 1 },
    },
  });
  if (!campaign) return false;
  if (campaign.dmId === userId || campaign.characters.length > 0) return true;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isAdmin: true } });
  return Boolean(user?.isAdmin);
}

/**
 * Barra, antes dos handlers, qualquer evento para uma mesa de que o usuário não participa.
 * Estar na sala vale como autorização: a consulta ao banco só acontece na entrada, e
 * `refreshCampaignRoom` tira da sala quem perdeu o acesso.
 */
export function guardCampaignRooms(socket: Socket): void {
  // Em fila: a consulta da entrada na sala não pode deixar um evento passar na frente de outro.
  let queue: Promise<void> = Promise.resolve();

  socket.use((packet, next) => {
    queue = queue
      .then(async () => {
        const [event, payload] = packet;
        if (EVENTS_WITHOUT_ROOM.has(event)) {
          next();
          // O presence:update pode trocar o usuário do socket: espera o handler antes do próximo evento.
          await new Promise((resolve) => setImmediate(resolve));
          return;
        }

        const room = payload?.campaignId;
        const userId = getSocketUserId(socket);
        if (!userId || typeof room !== 'string' || !room) return;
        // O id do socket e a sala admin-watch também estão em socket.rooms, mas não são mesas.
        const alreadyIn = room !== socket.id && room !== 'admin-watch' && socket.rooms.has(room);
        if (alreadyIn || (await canAccessRoom(userId, room))) return next();

        // Tirado da mesa com a ficha aberta: os dados continuam rolando, só para ele.
        if (event.startsWith('dice:')) {
          packet[1] = { ...payload, campaignId: vaultRoom(userId) };
          next();
        }
      })
      .catch((error) => console.error('Erro ao conferir acesso à sala da mesa:', error));
  });
}

/** Outro usuário assumiu o mesmo socket: sai das salas do anterior. */
export function leaveAllRooms(socket: Socket): void {
  for (const room of [...socket.rooms]) {
    if (room !== socket.id) socket.leave(room);
  }
}

/** Chamar depois de tirar um personagem da mesa ou de excluí-la: desconecta da sala quem perdeu o acesso. */
export async function refreshCampaignRoom(
  io: Server | undefined | null,
  campaignId: string | null | undefined
): Promise<void> {
  if (!io || !campaignId) return;
  for (const socketId of [...(io.sockets.adapter.rooms.get(campaignId) ?? [])]) {
    const socket = io.sockets.sockets.get(socketId);
    if (!socket) continue;
    const userId = getSocketUserId(socket);
    // Na dúvida, sai: se ainda tiver acesso, o próximo evento dele confere de novo no banco.
    const allowed = userId ? await canAccessRoom(userId, campaignId).catch(() => false) : false;
    if (!allowed) socket.leave(campaignId);
  }
}
