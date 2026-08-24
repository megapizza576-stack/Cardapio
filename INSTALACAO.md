# Instalação

Do zero até o primeiro pedido impresso. Reserve uma hora na primeira vez.

---

## 1. Criar o banco

1. Crie uma conta em [supabase.com](https://supabase.com) e um projeto novo.
   Escolha a região **South America (São Paulo)** — menos atraso.
2. No menu lateral: **SQL Editor** → **New query**.
3. Cole o conteúdo inteiro de `supabase/schema.sql` e clique em **Run**.
4. Em **Table Editor** → `taxas_entrega`, troque os bairros de exemplo pelos
   bairros reais de Catalão e as taxas de verdade.

A regra de entrega grátis acima de R$ 80 aparece em dois lugares: na função
`criar_pedido` (dentro do `schema.sql`) e na constante
`ENTREGA_GRATIS_ACIMA` no `index.html`. Se mudar o valor, mude nos dois — o
banco é quem manda, o site só mostra.

## 2. Criar o login da equipe

1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. E-mail e senha (ex.: `admin@megapizza.com.br`). Marque *Auto confirm user*.
3. **Authentication** → **Providers** → **Email**: desligue *Enable signup*.

Esse terceiro passo é importante. Sem ele, qualquer pessoa cria uma conta
sozinha e entra no painel de pedidos.

## 3. Conectar o site ao banco

Em **Project Settings** → **API**, copie:

- **Project URL**
- **anon public**

Cole os dois no `config.js`:

```js
window.MEGA_CONFIG = {
  SUPABASE_URL: 'https://abcdefgh.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOi...'
};
```

## 4. Publicar o cardápio pela primeira vez

A tabela `cardapio` nasce vazia. Para preencher:

1. Abra o `index.html` (pode ser um duplo clique, direto do seu computador).
2. Entre na área administrativa com o e-mail e a senha do passo 2.
3. Clique em **Salvar alterações**.

Pronto: o cardápio foi publicado no servidor. Daí em diante, toda alteração
de preço aparece para qualquer cliente na hora — que era o problema do
arquivo antigo, onde a edição ficava presa no navegador de quem editou.

## 5. Subir o site

Está no [README](README.md#publicar-no-github-pages): repositório no GitHub,
Pages ligado, endereço pronto.

Depois de publicado, teste um pedido de mentira pelo celular e veja se ele
aparece em `painel.html`. Se aparecer, o mais difícil já passou.

## 6. Ligar a impressora

No computador da pizzaria (Windows serve):

1. Instale o [Node.js](https://nodejs.org), versão LTS.
2. Copie a pasta `impressora` para o PC.
3. Abra o Prompt de Comando nessa pasta e rode:

```bash
npm install
```

4. Copie `config.exemplo.json` para `config.json` e preencha. A
   `serviceRoleKey` está em **Project Settings** → **API** → *service_role*.

**Endereço da impressora**, conforme a ligação da sua Epson:

| Como está ligada | O que escrever em `impressoraCaixa` |
|---|---|
| Rede/Ethernet | `tcp://192.168.0.100:9100` — troque pelo IP da Epson |
| USB no Windows | `printer:Nome Da Impressora`, o nome exato de Dispositivos e Impressoras |
| USB, achar sozinho | `printer:auto` |

Se a Epson for de rede e você não souber o IP, imprima a folha de teste dela
(costuma ser segurar o botão *Feed* ao ligar): o IP vem no papel.

Uma impressora só? Apague a linha `impressoraCozinha` e deixe
`"imprimirCozinha": false`.

5. Ligue o agente:

```bash
npm start
```

A janela mostra cada impressão. Deixe aberta — fechando, para de imprimir.

### Subir sozinho quando o PC liga

Aperte `Windows + R`, digite `shell:startup` e Enter. Crie nessa pasta um
atalho para um arquivo `iniciar.bat` com o conteúdo:

```bat
cd /d C:\caminho\para\impressora
npm start
```

---

## Quando alguma coisa não funciona

**O cardápio abre mas os preços são os antigos.** O `config.js` está em
branco ou com os dados errados. Abra o console do navegador (F12) e veja se
aparece erro do Supabase.

**"Preço inválido" ao confirmar o pedido.** O cardápio publicado no banco
está diferente do que o cliente tem em tela — normal logo depois de mudar
preço com alguém no meio do pedido. O cliente recarrega a página e refaz.

**O painel não recebe pedido novo sem atualizar a página.** O tempo real não
subiu. Confira se a última linha do `schema.sql`
(`alter publication supabase_realtime add table public.pedidos`) rodou sem
erro.

**O agente reclama de conexão com a impressora.** Teste o caminho: se for
rede, veja se o PC alcança o IP da Epson; se for USB, confira se o nome em
`config.json` é idêntico ao de Dispositivos e Impressoras, acentos
inclusive.

**Saiu papel com caracteres estranhos.** Sua Epson usa outra tabela de
caracteres. O agente já tira os acentos antes de imprimir, então o texto
deve sair limpo — se ainda vier torto, me diga o modelo exato.

**Um pedido não imprimiu.** Ele continua na fila: o agente só marca como
impresso depois que a impressora confirma. Ou espere a próxima rodada, ou
clique em *imprimir de novo* na comanda dentro do painel.
