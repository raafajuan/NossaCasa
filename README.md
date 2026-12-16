# Nossa Casa

Finanças da casa: gastos, cartões e parcelas, entradas, vale-presente e dinheiro guardado.

O repositório tem só o código. Os dados ficam no Supabase e só são lidos por quem entra com a senha. Não coloque aqui valores reais, senhas ou a chave `secret`.

## Preparar o banco (uma vez)

1. No Supabase, abra **SQL Editor**, cole o conteúdo de `supabase/migrations/20261216120000_inicial.sql` e clique em **Run**.
2. Em **Authentication › Users › Add user › Create new user**, crie o usuário `nossacasa@nossacasa.test` com **Auto Confirm User** marcado. A senha no painel é `nossacasa-` seguido da senha curta usada no app.
3. Em **Authentication › Sign In / Providers**, deixe **Allow new users to sign up** desligado.

## Publicar

**Settings › Pages › Deploy from a branch › main › / (root)**.

## Regras de cálculo

- Compra no cartão pesa no mês em que a fatura vence; parcelada, uma parcela por mês.
- Compra no dia do fechamento entra na fatura seguinte.
- Vale-presente é um saldo separado do dinheiro do mês.
- Ao atualizar o saldo de uma conta, a diferença para o saldo calculado é o rendimento.

## Testes

`npm test`
