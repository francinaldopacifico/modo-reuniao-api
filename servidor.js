const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const db = new Database(path.join(__dirname, 'licencas.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS licencas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chave TEXT NOT NULL UNIQUE,
    device_id TEXT DEFAULT NULL,
    status TEXT DEFAULT 'ativa',
    data_ativacao TEXT DEFAULT NULL
  )
`);
db.prepare("INSERT OR IGNORE INTO licencas (chave) VALUES ('APP-1234-ABCD')").run();

app.post('/ativar.php', (req, res) => {
  const chave = (req.body.chave || '').trim().toUpperCase();
  const device_id = (req.body.device_id || '').trim();

  if (!chave || !device_id) {
    return res.json({ sucesso: false, mensagem: 'Chave ou ID do aparelho não informados.' });
  }

  const row = db.prepare("SELECT * FROM licencas WHERE chave = ? AND status = 'ativa'").get(chave);

  if (row) {
    if (!row.device_id) {
      db.prepare("UPDATE licencas SET device_id = ?, data_ativacao = datetime('now') WHERE id = ?").run(device_id, row.id);
      return res.json({ sucesso: true, mensagem: 'Aplicativo ativado com sucesso!' });
    } else if (row.device_id === device_id) {
      return res.json({ sucesso: true, mensagem: 'Acesso liberado.' });
    } else {
      return res.json({ sucesso: false, mensagem: 'Esta chave já está sendo usada em outro aparelho.' });
    }
  } else {
    return res.json({ sucesso: false, mensagem: 'Chave inválida ou bloqueada.' });
  }
});

app.post('/webhook.php', (req, res) => {
  const dados = req.body;
  if (dados.status === 'approved' || dados.status === 'paid') {
    const email = dados.customer?.email || 'cliente@email.com';
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const parte1 = Array(4).fill(0).map(() => chars[crypto.randomInt(chars.length)]).join('');
    const parte2 = Array(4).fill(0).map(() => chars[crypto.randomInt(chars.length)]).join('');
    const novaChave = `APP-${parte1}-${parte2}`;
    try {
      db.prepare("INSERT INTO licencas (chave, status) VALUES (?, 'ativa')").run(novaChave);
      return res.status(200).json({ sucesso: true, mensagem: 'Chave gerada com sucesso.', chave: novaChave });
    } catch (err) {
      return res.status(500).json({ sucesso: false, mensagem: 'Erro ao salvar no banco.' });
    }
  }
  return res.status(200).json({ sucesso: false, mensagem: 'Aguardando pagamento.' });
});

app.get('/download', (req, res) => {
  res.send(`
    <!DOCTYPE html><html lang="pt-BR">
    <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
    <title>Download - Modo Reunião</title>
    <script src="https://cdn.tailwindcss.com"></script></head>
    <body class="bg-blue-50 flex items-center justify-center h-screen font-sans antialiased">
      <div class="bg-white rounded-[2rem] shadow-xl p-8 w-80 text-center">
        <div class="bg-blue-100 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4 text-blue-600 text-2xl">📲</div>
        <h1 class="text-xl font-bold text-blue-900 mb-2">Baixar App</h1>
        <p class="text-blue-600 text-xs mb-4">Informe sua chave para baixar.</p>
        <form method="GET" action="/download.php">
          <input type="text" name="chave" placeholder="Ex: APP-1234-ABCD"
            class="w-full mb-4 px-4 py-3 bg-blue-50 border border-blue-100 rounded-xl text-center font-bold tracking-wider focus:outline-none focus:ring-2 focus:ring-blue-400 uppercase">
          <button type="submit" class="bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 px-8 rounded-full w-full transition-all shadow-md shadow-blue-300">Baixar App</button>
        </form>
      </div>
    </body></html>
  `);
});

app.get('/download.php', (req, res) => {
  const chave = (req.query.chave || '').trim().toUpperCase();
  const row = db.prepare("SELECT * FROM licencas WHERE chave = ? AND status = 'ativa'").get(chave);
  if (row) {
    res.status(200).json({ sucesso: true, mensagem: 'Chave válida! Link: https://render.com/seu-app/ModoReuniao.apk' });
  } else {
    res.status(403).send('<html><body style="font-family:sans-serif;display:flex;height:100vh;align-items:center;justify-content:center;background:#EFF6FF"><div style="background:white;padding:32px;border-radius:24px;text-align:center;width:320px"><h2 style="color:#1E3A5F">Chave inválida</h2><p style="color:#2563EB;font-size:14px">Informe uma chave válida para baixar o app.</p><a href="/download" style="color:#3B82F6">Voltar</a></div></body></html>');
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});