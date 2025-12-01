const express = require("express");
const path = require("path");
const { createClient } = require("redis");

const app = express();
const PORT = 3000;

// ----- Conexão com o Redis -----
const client = createClient({
  url: "redis://localhost:6379" // padrão local
});

client.on("error", (err) => {
  console.error("Erro no Redis:", err);
});

client.connect(); // retorna uma Promise, mas aqui é simples

// ----- Middlewares -----
app.use(express.json()); // para ler JSON do fetch
app.use(express.static(path.join(__dirname, "public"))); // serve index.html, css, imgs

// ----- Rota para receber o pedido -----
app.post("/pedido", async (req, res) => {
  try {
    const itens = req.body.itens || [];

    if (!Array.isArray(itens) || itens.length === 0) {
      return res.status(400).json({ erro: "Carrinho vazio" });
    }

    // calcula total do pedido
    const total = itens.reduce(
      (soma, item) => soma + item.preco * item.quantidade,
      0
    );

    // gera um novo ID de pedido usando contador no Redis
    const id = await client.incr("next_pedido_id");

    const chavePedido = `pedido:${id}`;

    // salva o pedido como HASH no Redis
    await client.hSet(chavePedido, {
      id: id.toString(),
      total: total.toFixed(2),
      criado_em: new Date().toISOString(),
      itens: JSON.stringify(itens) // salva os itens como JSON
    });

    // adiciona o id do pedido em uma lista para poder listar depois
    await client.lPush("pedidos", id.toString());

    return res.json({
      ok: true,
      id,
      total: total.toFixed(2)
    });
  } catch (err) {
    console.error("Erro ao salvar pedido:", err);
    return res.status(500).json({ erro: "Erro ao salvar pedido" });
  }
});

// ----- Rota opcional para listar pedidos salvos (para teste) -----
app.get("/pedidos", async (req, res) => {
  try {
    const ids = await client.lRange("pedidos", 0, -1);
    const pedidos = [];

    for (const id of ids) {
      const dados = await client.hGetAll(`pedido:${id}`);
      if (Object.keys(dados).length > 0) {
        dados.itens = JSON.parse(dados.itens);
        pedidos.push(dados);
      }
    }

    res.json(pedidos);
  } catch (err) {
    console.error("Erro ao buscar pedidos:", err);
    res.status(500).json({ erro: "Erro ao buscar pedidos" });
  }
});

// ----- Sobe o servidor -----
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
