import { PrismaClient, TicketPriority, TicketStatus } from '@prisma/client';
import { hash } from 'bcryptjs';

const prisma = new PrismaClient();

type SeedTicket = {
  clientEmail: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: Date;
  resolvedAt?: Date;
};

type SeedTicketRow = [
  clientEmail: string,
  title: string,
  description: string,
  status: TicketStatus,
  priority: TicketPriority,
  createdAt: string,
  resolvedAt?: string,
];

function requiredEnvironment(name: 'SEED_ADMIN_EMAIL' | 'SEED_ADMIN_PASSWORD' | 'SEED_SUPPORT_EMAIL' | 'SEED_SUPPORT_PASSWORD') {
  const value = process.env[name];
  if (!value || value.startsWith('replace-')) {
    throw new Error(`${name} deve ser definido com um valor seguro antes do seed.`);
  }

  return value;
}

const clients = [
  { name: 'Almeida Contabilidade', company: 'Almeida Contabilidade Ltda.', email: 'contato@almeidacontabilidade.example', phone: '+55 11 3000-1001' },
  { name: 'Brisa Digital', company: 'Brisa Digital Tecnologia', email: 'suporte@brisadigital.example', phone: '+55 11 3000-1002' },
  { name: 'Cooperativa Horizonte', company: 'Cooperativa Horizonte', email: 'ti@horizonte.example', phone: '+55 11 3000-1003' },
];

const ticketRows: SeedTicketRow[] = [
  ['contato@almeidacontabilidade.example', 'Acesso ao portal indisponível', 'Usuários não conseguem acessar o portal administrativo desde o início da manhã.', 'OPEN', 'HIGH', '2026-11-03T09:10:00.000Z'],
  ['suporte@brisadigital.example', 'Atualização de cadastro de contato', 'Solicitação para atualizar o telefone de contato técnico no cadastro.', 'OPEN', 'LOW', '2026-11-04T10:30:00.000Z'],
  ['ti@horizonte.example', 'Lentidão na consulta de relatórios', 'A geração de relatórios mensais está demorando mais do que o esperado.', 'IN_PROGRESS', 'MEDIUM', '2026-11-05T13:00:00.000Z'],
  ['contato@almeidacontabilidade.example', 'Erro ao exportar planilha', 'A exportação de dados para planilha termina com uma mensagem de erro genérica.', 'IN_PROGRESS', 'HIGH', '2026-11-06T14:20:00.000Z'],
  ['suporte@brisadigital.example', 'Dúvida sobre permissões de usuário', 'A equipe precisa confirmar quais permissões são necessárias para novos operadores.', 'OPEN', 'LOW', '2026-11-07T08:45:00.000Z'],
  ['ti@horizonte.example', 'Notificações por e-mail não chegam', 'Notificações de alterações em chamados não foram recebidas por parte da equipe.', 'RESOLVED', 'MEDIUM', '2026-11-08T11:15:00.000Z', '2026-11-08T15:40:00.000Z'],
  ['contato@almeidacontabilidade.example', 'Solicitação de relatório mensal', 'Solicitação de orientação para obter o relatório consolidado do mês.', 'RESOLVED', 'LOW', '2026-11-09T09:00:00.000Z', '2026-11-09T10:05:00.000Z'],
  ['suporte@brisadigital.example', 'Falha ao anexar documento', 'O sistema rejeita um documento PDF válido durante o envio de anexo.', 'IN_PROGRESS', 'MEDIUM', '2026-11-10T16:10:00.000Z'],
  ['ti@horizonte.example', 'Integração externa retorna erro', 'A integração com o serviço externo passou a retornar código de erro inesperado.', 'OPEN', 'HIGH', '2026-11-11T10:50:00.000Z'],
  ['contato@almeidacontabilidade.example', 'Tela de clientes sem atualização', 'A lista de clientes não reflete uma alteração feita recentemente.', 'RESOLVED', 'MEDIUM', '2026-11-12T13:25:00.000Z', '2026-11-12T16:00:00.000Z'],
  ['suporte@brisadigital.example', 'Solicitação de treinamento inicial', 'A nova equipe solicitou um treinamento de navegação pelas funcionalidades principais.', 'OPEN', 'LOW', '2026-11-13T09:35:00.000Z'],
  ['ti@horizonte.example', 'Consulta apresenta dados duplicados', 'Uma consulta específica apresenta registros duplicados para alguns usuários.', 'IN_PROGRESS', 'HIGH', '2026-11-14T11:45:00.000Z'],
  ['contato@almeidacontabilidade.example', 'Redefinição de acesso administrativo', 'O responsável administrativo precisa recuperar o acesso à conta corporativa.', 'RESOLVED', 'HIGH', '2026-11-15T08:20:00.000Z', '2026-11-15T09:10:00.000Z'],
  ['suporte@brisadigital.example', 'Filtro de período não retorna resultados', 'O filtro de período não mostra resultados para uma faixa de datas válida.', 'OPEN', 'MEDIUM', '2026-11-16T14:00:00.000Z'],
  ['ti@horizonte.example', 'Pedido de atualização cadastral', 'A cooperativa solicitou atualização do e-mail utilizado para comunicações.', 'RESOLVED', 'LOW', '2026-11-17T10:10:00.000Z', '2026-11-17T11:00:00.000Z'],
  ['contato@almeidacontabilidade.example', 'Erro de validação ao salvar formulário', 'O formulário apresenta erro de validação mesmo com os campos obrigatórios preenchidos.', 'IN_PROGRESS', 'MEDIUM', '2026-11-18T15:30:00.000Z'],
  ['suporte@brisadigital.example', 'Solicitação de histórico de chamados', 'A equipe pediu orientação para localizar o histórico de chamados anteriores.', 'RESOLVED', 'LOW', '2026-11-19T09:25:00.000Z', '2026-11-19T10:20:00.000Z'],
  ['ti@horizonte.example', 'Acesso de suporte para novo colaborador', 'É necessário provisionar acesso de suporte para uma nova pessoa da equipe.', 'OPEN', 'MEDIUM', '2026-11-20T13:15:00.000Z'],
  ['contato@almeidacontabilidade.example', 'Relatório apresenta totais divergentes', 'Os totais do relatório de acompanhamento precisam ser revisados pela equipe técnica.', 'OPEN', 'HIGH', '2026-11-21T11:35:00.000Z'],
  ['suporte@brisadigital.example', 'Confirmação de manutenção programada', 'O cliente solicitou confirmação da janela prevista para manutenção programada.', 'RESOLVED', 'LOW', '2026-11-22T08:50:00.000Z', '2026-11-22T09:30:00.000Z'],
];

const tickets: SeedTicket[] = ticketRows.map(([clientEmail, title, description, status, priority, createdAt, resolvedAt]) => ({
  clientEmail,
  title,
  description,
  status,
  priority,
  createdAt: new Date(createdAt),
  resolvedAt: resolvedAt ? new Date(resolvedAt) : undefined,
}));

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('O seed de demonstração não pode ser executado em produção.');
  }

  const adminEmail = requiredEnvironment('SEED_ADMIN_EMAIL').trim().toLowerCase();
  const supportEmail = requiredEnvironment('SEED_SUPPORT_EMAIL').trim().toLowerCase();
  const [adminHash, supportHash] = await Promise.all([
    hash(requiredEnvironment('SEED_ADMIN_PASSWORD'), 12),
    hash(requiredEnvironment('SEED_SUPPORT_PASSWORD'), 12),
  ]);

  const [admin, support] = await Promise.all([
    prisma.user.upsert({
      where: { email: adminEmail },
      update: { name: 'Administrador', passwordHash: adminHash, role: 'ADMIN', active: true },
      create: { name: 'Administrador', email: adminEmail, passwordHash: adminHash, role: 'ADMIN' },
    }),
    prisma.user.upsert({
      where: { email: supportEmail },
      update: { name: 'Suporte', passwordHash: supportHash, role: 'SUPPORT', active: true },
      create: { name: 'Suporte', email: supportEmail, passwordHash: supportHash, role: 'SUPPORT' },
    }),
  ]);

  const seededClients = await Promise.all(clients.map(async (client) => {
    const existingClient = await prisma.client.findFirst({
      where: { name: client.name, email: client.email },
      select: { id: true },
    });

    if (existingClient) {
      return prisma.client.update({
        where: { id: existingClient.id },
        data: { ...client, active: true },
      });
    }

    return prisma.client.create({ data: client });
  }));
  const clientsByEmail = new Map(seededClients.map((client) => [client.email, client]));

  for (const [index, ticket] of tickets.entries()) {
    const client = clientsByEmail.get(ticket.clientEmail);
    if (!client) throw new Error(`Cliente de seed não encontrado: ${ticket.clientEmail}`);

    const createdById = index % 2 === 0 ? admin.id : support.id;
    const existingTicket = await prisma.ticket.findFirst({
      where: { title: ticket.title, createdById },
      select: { id: true },
    });

    if (!existingTicket) {
      await prisma.ticket.create({
        data: {
          title: ticket.title,
          description: ticket.description,
          status: ticket.status,
          priority: ticket.priority,
          createdAt: ticket.createdAt,
          resolvedAt: ticket.resolvedAt,
          clientId: client.id,
          createdById,
        },
      });
    }
  }

  console.info('Seed concluído: 2 usuários, 3 clientes e 20 chamados de demonstração.');
}

main()
  .finally(async () => prisma.$disconnect())
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
