import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, Easing, Pressable, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, View, Platform, useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

// ---------- Tipos e constantes ----------
type Perfil = { peso: number; nivel: number; acorda: number; dorme: number };
type Dia = { ml: number; treino: boolean; calor: boolean; meta: number; log: number[] };
type Dados = { perfil: Perfil | null; dias: Record<string, Dia> };
type Aba = 'hoje' | 'semana' | 'perfil';

const CHAVE = 'agua:v1';
const NIVEIS = ['Leve', 'Moderado', 'Intenso'];
const FATOR = [1, 1.15, 1.3];
const COR = {
  fundo: '#E9F3F6', tinta: '#08243A', agua: '#2FA4E0', profundo: '#0B5C8A',
  suave: '#D3E9F1', apoio: '#52707F', branco: '#FFFFFF', calor: '#F08A4B',
};

// ---------- Meta inteligente ----------
// Base: 35 ml por kg, ajustada pelo nível de atividade. Depois soma o contexto do dia.
const metaBase = (p: Perfil) => Math.round((p.peso * 35 * FATOR[p.nivel]) / 50) * 50;
const metaDia = (p: Perfil, treino: boolean, calor: boolean) =>
  metaBase(p) + (treino ? 500 : 0) + (calor ? 300 : 0);

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmt = (n: number) => n.toLocaleString('pt-BR');
const hora = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`;

// ---------- Notificações ----------
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, shouldShowBanner: true, shouldShowList: true,
    shouldPlaySound: false, shouldSetBadge: false,
  }),
});

// Distribui os lembretes ao longo do período acordado, um por copo de 250 ml.
async function agendar(p: Perfil) {
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.cancelAllScheduledNotificationsAsync();
    const acordado = ((p.dorme - p.acorda + 24) % 24) || 16;
    const n = Math.min(12, Math.max(4, Math.round(metaBase(p) / 250)));
    const passo = acordado / n;
    for (let i = 0; i < n; i++) {
      const h = p.acorda + passo * (i + 0.5);
      await Notifications.scheduleNotificationAsync({
        content: { title: 'Hora de beber água', body: 'Um copo agora mantém você na meta de hoje.' },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: Math.floor(h) % 24, minute: Math.round((h % 1) * 60) % 60,
        },
      });
    }
  } catch {}
}

// Dispara uma notificação em 5 segundos, útil para testar e para mostrar no vídeo.
async function testarLembrete() {
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Hora de beber água', body: 'Um copo agora mantém você na meta de hoje.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5 },
    });
  } catch {}
}

// ---------- App ----------
export default function App() {
  return (
    <SafeAreaProvider>
      <Raiz />
    </SafeAreaProvider>
  );
}

function Raiz() {
  const insets = useSafeAreaInsets();
  const [dados, setDados] = useState<Dados>({ perfil: null, dias: {} });
  const [pronto, setPronto] = useState(false);
  const [aba, setAba] = useState<Aba>('hoje');
  const [abertura, setAbertura] = useState(true);
  const { width } = useWindowDimensions();
  const pager = useRef<any>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const ABAS: Aba[] = ['hoje', 'semana', 'perfil'];
  const irPara = (i: number) => {
    setAba(ABAS[i]);
    pager.current?.scrollTo({ x: i * width, animated: true });
  };

  // Dados de exemplo para a tela Semana (segurar o título liga, segurar a legenda limpa).
  const exemplo = (ligar: boolean) =>
    setDados((d) => {
      if (!d.perfil) return d;
      const dias: Record<string, Dia> = {};
      if (d.dias[hoje()]) dias[hoje()] = d.dias[hoje()];
      if (ligar) {
        const meta = metaDia(d.perfil, false, false);
        [1.05, 0.8, 1.1, 0.95, 1.02, 0.7].forEach((r, i) => {
          const dt = new Date();
          dt.setDate(dt.getDate() - (6 - i));
          const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
          dias[k] = { ml: Math.round((meta * r) / 50) * 50, treino: false, calor: false, meta, log: [] };
        });
      }
      return { ...d, dias };
    });

  useEffect(() => {
    AsyncStorage.getItem(CHAVE)
      .then((s) => { if (s) setDados(JSON.parse(s)); })
      .finally(() => setPronto(true));
  }, []);
  useEffect(() => {
    if (pronto) AsyncStorage.setItem(CHAVE, JSON.stringify(dados));
  }, [dados, pronto]);

  const salvarPerfil = (p: Perfil) => {
    setDados((d) => ({ ...d, perfil: p }));
    agendar(p);
    irPara(0);
  };

  const atualizarDia = (fn: (d: Dia) => Dia) =>
    setDados((d) => {
      const base: Dia = d.dias[hoje()] ?? { ml: 0, treino: false, calor: false, meta: 0, log: [] };
      const novo = fn(base);
      novo.meta = metaDia(d.perfil!, novo.treino, novo.calor);
      return { ...d, dias: { ...d.dias, [hoje()]: novo } };
    });

  if (abertura) return <Boasvindas onFim={() => setAbertura(false)} />;
  if (!pronto) return <View style={s.tela} />;
  const semPerfil = !dados.perfil;
  const abaAtiva: Aba = semPerfil ? 'perfil' : aba;

  return (
    <View style={[s.tela, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" />
      {semPerfil ? (
        <View style={s.corpo}>
          <PerfilTela inicial={null} onSalvar={salvarPerfil} primeiraVez />
        </View>
      ) : (
        <Animated.ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          style={s.corpo}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
          onMomentumScrollEnd={(e) => setAba(ABAS[Math.round(e.nativeEvent.contentOffset.x / width)])}
        >
          <Pagina i={0} largura={width} scrollX={scrollX}>
            <Hoje dados={dados} atualizarDia={atualizarDia} />
          </Pagina>
          <Pagina i={1} largura={width} scrollX={scrollX}>
            <Semana dados={dados} onExemplo={exemplo} />
          </Pagina>
          <Pagina i={2} largura={width} scrollX={scrollX}>
            <PerfilTela inicial={dados.perfil} onSalvar={salvarPerfil} primeiraVez={false} />
          </Pagina>
        </Animated.ScrollView>
      )}
      {!semPerfil && (
        <View style={[s.abas, { marginBottom: Math.max(insets.bottom, 12) }]}>
          <Animated.View
            style={[
              s.abaBarra,
              {
                left: (width - 32) / 6 - 18,
                transform: [{ translateX: scrollX.interpolate({ inputRange: [0, width * 2], outputRange: [0, ((width - 32) / 3) * 2] }) }],
              },
            ]}
          />
          {ABAS.map((a, i) => (
            <Pressable key={a} style={s.aba} onPress={() => irPara(i)}>
              <Text style={[s.abaTxt, aba === a && s.abaOn]}>
                {a === 'hoje' ? 'Hoje' : a === 'semana' ? 'Semana' : 'Meu perfil'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// ---------- Página do carrossel ----------
// Cada tela perde um pouco de brilho e tamanho ao sair e ganha ao entrar.
function Pagina({ i, largura, scrollX, children }: { i: number; largura: number; scrollX: Animated.Value; children: React.ReactNode }) {
  const faixa = [(i - 1) * largura, i * largura, (i + 1) * largura];
  return (
    <Animated.View
      style={{
        width: largura,
        opacity: scrollX.interpolate({ inputRange: faixa, outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' }),
        transform: [{ scale: scrollX.interpolate({ inputRange: faixa, outputRange: [0.92, 1, 0.92], extrapolate: 'clamp' }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

// ---------- Boas-vindas ----------
// Logo "Gota": uma gota d'água com brilho, feita só com Views (sem imagens).
function Boasvindas({ onFim }: { onFim: () => void }) {
  const queda = useRef(new Animated.Value(-320)).current;
  const escala = useRef(new Animated.Value(0.6)).current;
  const aneis = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const nome = useRef(new Animated.Value(0)).current;
  const frase = useRef(new Animated.Value(0)).current;
  const saida = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(queda, { toValue: 0, duration: 800, easing: Easing.bounce, useNativeDriver: true }),
        Animated.timing(escala, { toValue: 1, duration: 800, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.stagger(
          250,
          aneis.map((a) =>
            Animated.timing(a, { toValue: 1, duration: 1300, easing: Easing.out(Easing.quad), useNativeDriver: true })
          )
        ),
        Animated.sequence([
          Animated.timing(nome, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(frase, { toValue: 1, duration: 500, useNativeDriver: true }),
        ]),
      ]),
      Animated.delay(400),
      Animated.timing(saida, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start(() => onFim());
  }, []);

  const sobe = (v: Animated.Value) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  });

  return (
    <Animated.View style={[s.boas, { opacity: saida }]}>
      <View style={s.logoArea}>
        {aneis.map((a, i) => (
          <Animated.View
            key={i}
            style={[
              s.anel,
              {
                opacity: a.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.7, 0] }),
                transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.4] }) }],
              },
            ]}
          />
        ))}
        <Animated.View style={{ transform: [{ translateY: queda }, { scale: escala }] }}>
          <View style={s.gota}>
            <View style={s.brilho} />
          </View>
        </Animated.View>
      </View>
      <Animated.Text style={[s.boasNome, sobe(nome)]}>Gota</Animated.Text>
      <Animated.Text style={[s.boasFrase, sobe(frase)]}>Beba água no tempo certo</Animated.Text>
    </Animated.View>
  );
}

// ---------- Tela Hoje ----------
function Hoje({ dados, atualizarDia }: { dados: Dados; atualizarDia: (fn: (d: Dia) => Dia) => void }) {
  const p = dados.perfil!;
  const dia = dados.dias[hoje()] ?? { ml: 0, treino: false, calor: false, meta: 0, log: [] };
  const meta = metaDia(p, dia.treino, dia.calor);
  const pct = Math.min(1, dia.ml / meta);
  const nivel = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(nivel, { toValue: pct, duration: 700, useNativeDriver: false }).start();
  }, [pct]);

  const onda = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t = { duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    Animated.loop(
      Animated.sequence([Animated.timing(onda, { toValue: 1, ...t }), Animated.timing(onda, { toValue: 0, ...t })])
    ).start();
  }, []);

  const add = (ml: number) => atualizarDia((d) => ({ ...d, ml: d.ml + ml, log: [...d.log, ml] }));
  const desfazer = () =>
    atualizarDia((d) => {
      const ult = d.log[d.log.length - 1] ?? 0;
      return { ...d, ml: Math.max(0, d.ml - ult), log: d.log.slice(0, -1) };
    });

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <View style={s.blob} pointerEvents="none" />
      <Text style={s.titulo}>Hoje</Text>
      <Text style={s.sub}>
        {dia.ml >= meta ? 'Meta batida. Bom trabalho!' : `Faltam ${fmt(meta - dia.ml)} ml para a sua meta.`}
      </Text>

      <View style={s.copoArea}>
        <View style={s.copo}>
          <Animated.View
            style={[s.copoAgua, { height: nivel.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
          >
            <View style={s.fundoAgua} />
            {pct > 0 && (
              <>
                <Animated.View style={[s.onda, s.onda2, { transform: [{ translateX: onda.interpolate({ inputRange: [0, 1], outputRange: [0, -80] }) }] }]} />
                <Animated.View style={[s.onda, { transform: [{ translateX: onda.interpolate({ inputRange: [0, 1], outputRange: [-70, 0] }) }] }]} />
              </>
            )}
          </Animated.View>
          <View style={s.reflexo} />
          <View style={s.copoTexto}>
            <Text style={[s.pct, pct > 0.55 && { color: COR.branco }]}>{Math.round(pct * 100)}%</Text>
            <Text style={[s.pctSub, pct > 0.4 && { color: COR.branco }]}>
              {fmt(dia.ml)} de {fmt(meta)} ml
            </Text>
          </View>
        </View>
      </View>

      <View style={s.linha}>
        {[150, 250, 500].map((ml) => (
          <Pressable
            key={ml}
            style={({ pressed }) => [s.rapido, ml === 250 && s.rapidoPrincipal, pressed && { transform: [{ scale: 0.95 }] }]}
            onPress={() => add(ml)}
          >
            <Text style={[s.rapidoNum, ml === 250 && { color: COR.branco }]}>+{ml}</Text>
            <Text style={[s.rapidoUn, ml === 250 && { color: COR.suave }]}>ml</Text>
          </Pressable>
        ))}
      </View>
      <Pressable onPress={desfazer} disabled={!dia.log.length}>
        <Text style={[s.link, !dia.log.length && { opacity: 0.35 }]}>Desfazer último registro</Text>
      </Pressable>

      <View style={s.cartao}>
        <Text style={s.cartaoTitulo}>Meta inteligente</Text>
        <Text style={s.cartaoTxt}>
          Sua base é {fmt(metaBase(p))} ml (peso e atividade). Marque o que aconteceu hoje e a meta se ajusta.
        </Text>
        <Chip on={dia.treino} onPress={() => atualizarDia((d) => ({ ...d, treino: !d.treino }))}>
          Treinei hoje (+500 ml)
        </Chip>
        <Chip cor={COR.calor} on={dia.calor} onPress={() => atualizarDia((d) => ({ ...d, calor: !d.calor }))}>
          Dia quente (+300 ml)
        </Chip>
      </View>
    </ScrollView>
  );
}

// ---------- Tela Semana ----------
function Semana({ dados, onExemplo }: { dados: Dados; onExemplo: (ligar: boolean) => void }) {
  const nomes = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { nome: nomes[d.getDay()], dia: dados.dias[k] };
  });
  const batidas = dias.filter((x) => x.dia && x.dia.ml >= x.dia.meta).length;

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Pressable onLongPress={() => onExemplo(true)} delayLongPress={800}>
        <Text style={s.titulo}>Semana</Text>
      </Pressable>
      <Text style={s.sub}>Você bateu a meta em {batidas} de 7 dias.</Text>
      <View style={s.grafico}>
        {dias.map((x, i) => {
          const r = x.dia ? Math.min(1, x.dia.ml / x.dia.meta) : 0;
          const ok = x.dia && x.dia.ml >= x.dia.meta;
          return (
            <View key={i} style={s.colunaG}>
              <View style={s.trilho}>
                <View style={[s.barra, { height: `${Math.max(r * 100, 3)}%`, backgroundColor: ok ? COR.profundo : COR.agua }]} />
              </View>
              <Text style={[s.diaNome, i === 6 && { color: COR.agua }]}>{x.nome}</Text>
              <Text style={s.diaMl}>{x.dia ? (x.dia.ml / 1000).toFixed(1) : '0'}</Text>
            </View>
          );
        })}
      </View>
      <Pressable onLongPress={() => onExemplo(false)} delayLongPress={800}>
        <Text style={s.legenda}>Litros por dia. Barras escuras indicam meta batida.</Text>
      </Pressable>
    </ScrollView>
  );
}

// ---------- Tela Perfil ----------
function PerfilTela({ inicial, onSalvar, primeiraVez }: { inicial: Perfil | null; onSalvar: (p: Perfil) => void; primeiraVez: boolean }) {
  const [peso, setPeso] = useState(String(inicial?.peso ?? ''));
  const [nivel, setNivel] = useState(inicial?.nivel ?? 1);
  const [acorda, setAcorda] = useState(inicial?.acorda ?? 7);
  const [dorme, setDorme] = useState(inicial?.dorme ?? 23);
  const kg = parseFloat(peso.replace(',', '.'));
  const valido = kg >= 30 && kg <= 250;
  const previa = valido ? metaBase({ peso: kg, nivel, acorda, dorme }) : 0;

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Text style={s.titulo}>{primeiraVez ? 'Vamos calcular sua meta' : 'Meu perfil'}</Text>
      <Text style={s.sub}>Com poucos dados, o app define quanto você deve beber e quando lembrar.</Text>

      <Text style={s.rotulo}>Peso (kg)</Text>
      <TextInput style={s.input} value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder="Ex.: 70" placeholderTextColor={COR.apoio} />

      <Text style={s.rotulo}>Nível de atividade</Text>
      <View style={s.linha}>
        {NIVEIS.map((n, i) => (
          <Pressable key={n} style={[s.opcao, nivel === i && s.opcaoOn]} onPress={() => setNivel(i)}>
            <Text style={[s.opcaoTxt, nivel === i && { color: COR.branco }]}>{n}</Text>
          </Pressable>
        ))}
      </View>

      <Stepper rotulo="Acordo às" valor={hora(acorda)} onMenos={() => setAcorda((h) => (h + 23) % 24)} onMais={() => setAcorda((h) => (h + 1) % 24)} />
      <Stepper rotulo="Durmo às" valor={hora(dorme)} onMenos={() => setDorme((h) => (h + 23) % 24)} onMais={() => setDorme((h) => (h + 1) % 24)} />

      {valido && (
        <View style={s.cartao}>
          <Text style={s.cartaoTitulo}>Sua meta base: {fmt(previa)} ml por dia</Text>
          <Text style={s.cartaoTxt}>Lembretes entre {hora(acorda)} e {hora(dorme)}.</Text>
        </View>
      )}

      <Pressable style={[s.botao, s.botaoGrande, !valido && { opacity: 0.4 }]} disabled={!valido} onPress={() => onSalvar({ peso: kg, nivel, acorda, dorme })}>
        <Text style={s.botaoTxt}>{primeiraVez ? 'Começar' : 'Salvar perfil'}</Text>
      </Pressable>
      {!primeiraVez && (
        <Pressable onPress={testarLembrete}>
          <Text style={s.link}>Testar lembrete (chega em 5 segundos)</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

// ---------- Componentes pequenos ----------
function Chip({ on, onPress, children, cor }: { on: boolean; onPress: () => void; children: string; cor?: string }) {
  return (
    <Pressable style={[s.chip, on && { backgroundColor: cor ?? COR.profundo, borderColor: cor ?? COR.profundo }]} onPress={onPress}>
      <Text style={[s.chipTxt, on && { color: COR.branco }]}>{children}</Text>
    </Pressable>
  );
}

function Stepper({ rotulo, valor, onMenos, onMais }: { rotulo: string; valor: string; onMenos: () => void; onMais: () => void }) {
  return (
    <View style={s.stepper}>
      <Text style={s.rotuloStep}>{rotulo}</Text>
      <Pressable style={s.passo} onPress={onMenos}><Text style={s.passoTxt}>−</Text></Pressable>
      <Text style={s.valorStep}>{valor}</Text>
      <Pressable style={s.passo} onPress={onMais}><Text style={s.passoTxt}>+</Text></Pressable>
    </View>
  );
}

// ---------- Estilos ----------
const sombra = {
  shadowColor: '#0B5C8A', shadowOpacity: 0.16, shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 }, elevation: 5,
};

const s = StyleSheet.create({
  tela: { flex: 1, backgroundColor: COR.fundo, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
  corpo: { flex: 1 },
  boas: { flex: 1, backgroundColor: COR.tinta, alignItems: 'center', justifyContent: 'center' },
  logoArea: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  anel: { position: 'absolute', width: 120, height: 120, borderRadius: 60, borderWidth: 3, borderColor: COR.agua },
  gota: {
    width: 96, height: 96, backgroundColor: COR.agua,
    borderTopLeftRadius: 48, borderTopRightRadius: 0, borderBottomLeftRadius: 48, borderBottomRightRadius: 48,
    transform: [{ rotate: '-45deg' }],
  },
  brilho: { position: 'absolute', left: 16, top: 40, width: 18, height: 18, borderRadius: 9, backgroundColor: COR.branco, opacity: 0.5 },
  boasNome: { marginTop: 8, fontSize: 46, fontWeight: '800', color: COR.branco, letterSpacing: 1 },
  boasFrase: { marginTop: 8, fontSize: 17, color: COR.suave },
  scroll: { padding: 24, paddingBottom: 48 },
  blob: { position: 'absolute', top: -50, right: -80, width: 240, height: 240, borderRadius: 120, backgroundColor: COR.suave, opacity: 0.75 },
  titulo: { fontSize: 34, fontWeight: '800', color: COR.tinta, letterSpacing: -0.5 },
  sub: { fontSize: 16, color: COR.apoio, marginTop: 4, marginBottom: 18, lineHeight: 22 },
  copoArea: { alignItems: 'center', marginVertical: 10 },
  copo: {
    width: 200, height: 270, borderWidth: 3, borderColor: '#BFE0EE', backgroundColor: '#F7FBFC',
    borderTopLeftRadius: 14, borderTopRightRadius: 14, borderBottomLeftRadius: 56, borderBottomRightRadius: 56,
    overflow: 'hidden', justifyContent: 'flex-end',
  },
  copoAgua: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: COR.agua },
  fundoAgua: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '45%', backgroundColor: 'rgba(8,36,58,0.18)' },
  onda: { position: 'absolute', top: -9, left: -40, width: 420, height: 20, borderRadius: 10, backgroundColor: COR.agua },
  onda2: { top: -13, backgroundColor: 'rgba(47,164,224,0.5)' },
  reflexo: { position: 'absolute', left: 16, top: 24, width: 9, height: 120, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.55)' },
  copoTexto: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pct: { fontSize: 52, fontWeight: '800', color: COR.tinta },
  pctSub: { fontSize: 15, fontWeight: '600', color: COR.apoio },
  linha: { flexDirection: 'row', gap: 12, marginTop: 22 },
  rapido: { flex: 1, backgroundColor: COR.branco, borderRadius: 20, paddingVertical: 16, alignItems: 'center', ...sombra },
  rapidoPrincipal: { backgroundColor: COR.profundo },
  rapidoNum: { fontSize: 22, fontWeight: '800', color: COR.tinta },
  rapidoUn: { fontSize: 13, fontWeight: '600', color: COR.apoio },
  botao: { flex: 1, backgroundColor: COR.profundo, paddingVertical: 14, borderRadius: 18, alignItems: 'center' },
  botaoGrande: { flex: 0, marginTop: 24, paddingVertical: 17, ...sombra },
  botaoTxt: { color: COR.branco, fontSize: 17, fontWeight: '700' },
  link: { textAlign: 'center', color: COR.profundo, fontWeight: '600', marginTop: 16, fontSize: 15 },
  cartao: { backgroundColor: COR.branco, borderRadius: 24, padding: 20, marginTop: 24, ...sombra },
  cartaoTitulo: { fontSize: 18, fontWeight: '800', color: COR.tinta },
  cartaoTxt: { fontSize: 15, color: COR.apoio, marginTop: 6, marginBottom: 6, lineHeight: 21 },
  chip: { borderWidth: 2, borderColor: COR.suave, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 16, marginTop: 10, backgroundColor: '#F7FBFC' },
  chipOn: { backgroundColor: COR.agua, borderColor: COR.agua },
  chipTxt: { fontSize: 16, fontWeight: '700', color: COR.tinta },
  grafico: { flexDirection: 'row', height: 240, gap: 10, marginTop: 8 },
  colunaG: { flex: 1, alignItems: 'center' },
  trilho: { flex: 1, width: '100%', backgroundColor: COR.suave, borderRadius: 14, justifyContent: 'flex-end', overflow: 'hidden' },
  barra: { width: '100%', borderRadius: 14 },
  diaNome: { marginTop: 8, fontWeight: '800', color: COR.tinta },
  diaMl: { fontSize: 12, color: COR.apoio },
  legenda: { marginTop: 16, color: COR.apoio, fontSize: 14 },
  rotulo: { fontSize: 15, fontWeight: '800', color: COR.tinta, marginTop: 20, marginBottom: 8 },
  input: { backgroundColor: COR.branco, borderRadius: 16, padding: 16, fontSize: 18, color: COR.tinta, borderWidth: 2, borderColor: COR.suave },
  opcao: { flex: 1, borderWidth: 2, borderColor: COR.suave, borderRadius: 16, paddingVertical: 13, alignItems: 'center', backgroundColor: COR.branco },
  opcaoOn: { backgroundColor: COR.profundo, borderColor: COR.profundo },
  opcaoTxt: { fontWeight: '700', color: COR.tinta },
  stepper: { flexDirection: 'row', alignItems: 'center', marginTop: 16, backgroundColor: COR.branco, borderRadius: 18, padding: 10, paddingLeft: 16 },
  rotuloStep: { flex: 1, fontSize: 16, fontWeight: '600', color: COR.tinta },
  passo: { width: 40, height: 40, borderRadius: 20, backgroundColor: COR.suave, alignItems: 'center', justifyContent: 'center' },
  passoTxt: { fontSize: 22, fontWeight: '700', color: COR.profundo },
  valorStep: { width: 76, textAlign: 'center', fontSize: 18, fontWeight: '800', color: COR.tinta },
  abas: { flexDirection: 'row', backgroundColor: COR.branco, marginHorizontal: 16, borderRadius: 28, ...sombra, elevation: 10 },
  aba: { flex: 1, alignItems: 'center', paddingVertical: 17 },
  abaTxt: { fontSize: 15, fontWeight: '600', color: COR.apoio },
  abaOn: { color: COR.profundo, fontWeight: '800' },
  abaBarra: { position: 'absolute', top: 7, width: 36, height: 4, borderRadius: 2, backgroundColor: COR.agua },
});