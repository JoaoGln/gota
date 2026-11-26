# Gota

Aplicativo mobile de lembrete de hidratação, feito com React Native e Expo. O app calcula uma **meta diária inteligente** de água, que se ajusta ao peso, ao nível de atividade e ao que acontece no dia (treino e calor), e envia lembretes ao longo do período em que a pessoa está acordada.

Projeto desenvolvido para a atividade AT2-N2 de Desenvolvimento de Aplicativo Mobile.

## O problema

Muita gente esquece de beber água durante o dia, e a quantidade ideal muda de pessoa para pessoa e de dia para dia. O Gota resolve isso com uma meta personalizada e lembretes distribuídos no horário certo.

## Funcionalidades

- **Meta inteligente:** base de 35 ml por kg, ajustada pelo nível de atividade (leve, moderado ou intenso). Na tela Hoje, marcar "Treinei hoje" soma 500 ml e "Dia quente" soma 300 ml.
- **Registro rápido:** botões de 150, 250 e 500 ml, com opção de desfazer o último registro.
- **Copo animado:** a água sobe com ondas conforme a meta é atingida.
- **Lembretes:** notificações diárias distribuídas entre o horário de acordar e o de dormir.
- **Histórico semanal:** gráfico dos últimos 7 dias, com destaque para os dias em que a meta foi batida.
- **Navegação por deslize:** é possível deslizar para o lado entre Hoje, Semana e Meu perfil.
- **Tela de boas-vindas animada** a cada abertura.
- **Dados salvos no aparelho** (AsyncStorage), sem necessidade de conta ou internet.

## Tecnologias

- React Native com Expo (TypeScript)
- `@react-native-async-storage/async-storage`
- `expo-notifications`
- `react-native-safe-area-context`

## Pré-requisitos

- [Node.js](https://nodejs.org) versão LTS (18 ou superior)
- Um celular com o app **Expo Go** instalado (Play Store ou App Store)
- Celular e computador na **mesma rede Wi-Fi** (ou use o modo túnel, descrito abaixo)

## Como rodar

1. Clone o repositório e entre na pasta:

   ```bash
   git clone https://github.com/SEU-USUARIO/gota.git
   cd gota
   ```

2. Instale as dependências:

   ```bash
   npm install
   ```

3. Caso alguma biblioteca esteja faltando, instale com a versão compatível com o Expo:

   ```bash
   npx expo install @react-native-async-storage/async-storage expo-notifications react-native-safe-area-context
   ```

4. Inicie o projeto:

   ```bash
   npx expo start -c
   ```

5. Escaneie o QR code que aparece no terminal:
   - **Android:** pelo app Expo Go.
   - **iPhone:** pela câmera do celular.

### Problemas para conectar?

- Use o modo túnel: `npx expo start --tunnel` (aceite instalar o `@expo/ngrok` se pedir).
- Redes de faculdade ou Wi-Fi público costumam bloquear a conexão. Nesse caso, use o túnel ou o ponto de acesso (hotspot) do celular.
- Confira se o Expo Go está atualizado.
- Permita o Node.js no firewall do computador, em rede privada.

## Como usar

1. No primeiro acesso, informe peso, nível de atividade e horários de acordar e dormir. O app calcula a meta.
2. Na tela **Hoje**, registre os copos e marque o contexto do dia para ajustar a meta.
3. Na tela **Semana**, acompanhe o histórico.
4. Em **Meu perfil**, edite os dados e use "Testar lembrete" para receber uma notificação em 5 segundos.

### Para demonstração

Na tela **Semana**, segure o título por cerca de 1 segundo para preencher os dias anteriores com dados de exemplo. Segure o texto da legenda para limpar esses dias.

## Observações

- As notificações locais podem ter limitações no Expo Go dependendo da versão do Android e do SDK. Se não chegarem, confira as permissões do Expo Go nas configurações do celular.
- Os dados ficam apenas no aparelho. Limpar os dados do Expo Go apaga o histórico.

## Estrutura

```
gota/
├── App.tsx      # Todo o app: telas, lógica da meta, notificações e estilos
├── app.json     # Configuração do Expo (nome do app: Gota)
└── package.json
```

## Autor

João Gabriel Leite
