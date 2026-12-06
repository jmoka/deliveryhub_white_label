import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Icon from '../AppIcon';
import RestauranteSidebar from './RestauranteSidebar';
import MobileMenu from './MobileMenu';
import { ThemeToggle } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { useMinhaLojaSlug } from '../../hooks/useMinhaLojaSlug';
import { useMinhaLojaLogo } from '../../hooks/useMinhaLojaLogo';
import { useModulosEmpresa } from '../../hooks/useModulosEmpresa';
import { useSolicitacoesMotoboyCount } from '../../hooks/useSolicitacoesMotoboyCount';
import { useSolicitacoesServicoCount } from '../../hooks/useSolicitacoesServicoCount';
import { usePendenciaCadastroEstabelecimento } from '../../hooks/usePendenciaCadastroEstabelecimento';
import { usePontosPreparoLinks } from '../../hooks/usePontosPreparoLinks';
import { useRestauranteFavoritos } from '../../hooks/useRestauranteFavoritos';
import { getRestauranteNavLinks } from '../../config/restauranteNavLinks';
import { getMeusProdutos } from '../../services/restauranteService';
import AjudaContextual from '../AjudaContextual';

// Header compartilhado de toda a área /restaurante/*. Substitui o header
// duplicado (e divergente) que cada página tinha antes — ver plano
// "Layout compartilhado + favoritos na topbar".
// Bolinha de status do plano na barra superior — verde (em dia), laranja
// (vencendo em breve), amarela (vencida mas dentro da tolerância), azul
// (bloqueado — tolerância estourada).
const DIAS_ALERTA_VENCIMENTO = 5;

const fmtDataCurta = (v) => v ? new Date(v).toLocaleDateString('pt-BR') : '—';

// Ícones dos favoritos começam grandes/bem visíveis e só encolhem conforme a
// quantidade aumenta, pra continuar cabendo numa linha só na topbar.
const tamanhoFavoritos = (qtd) => {
  if (qtd <= 3) return { icone: 35, padding: 'p-3' };
  if (qtd <= 5) return { icone: 31, padding: 'p-2.5' };
  if (qtd <= 7) return { icone: 27, padding: 'p-2' };
  return { icone: 23, padding: 'p-1.5' };
};

const PlanoStatusDot = ({ planoStatus, onClick }) => {
  if (!planoStatus || !planoStatus.plano_nome) return null;

  // vencimento = fim do período (ver PlanosService.sincronizarPeriodo) — a
  // fatura só existe se já foi gerada (5 dias antes do vencimento, via cron
  // gerarFaturasAntecipadas, ou mais tarde no acesso/renovação manual).
  // Enquanto não existe fatura ainda, proxima_cobranca já é essa mesma data
  // projetada, então o aviso aparece igual, só que sem fatura_pendente_id.
  const vencimento = planoStatus.fatura_pendente_vencimento ?? planoStatus.proxima_cobranca;
  const diasAteVencer = vencimento
    ? Math.ceil((new Date(vencimento) - new Date()) / 86400000)
    : null;

  let cor = 'bg-green-500';
  let texto = 'Plano em dia';
  if (planoStatus.bloqueado) {
    cor = 'bg-blue-500';
    texto = `Painel bloqueado — fatura vencida em ${fmtDataCurta(planoStatus.fatura_pendente_vencimento)} (há ${planoStatus.dias_atraso} dia(s))`;
  } else if (planoStatus.dias_atraso > 0) {
    cor = 'bg-yellow-500';
    texto = `Assinatura vencida — vencimento em ${fmtDataCurta(planoStatus.fatura_pendente_vencimento)}. Regularize antes do bloqueio.`;
  } else if (diasAteVencer != null && diasAteVencer <= DIAS_ALERTA_VENCIMENTO) {
    cor = 'bg-orange-500';
    texto = `Vencimento em ${diasAteVencer} dia(s) (${fmtDataCurta(vencimento)})`;
  }

  return (
    <button onClick={onClick} title={texto}
      className="p-2 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] flex-shrink-0">
      <span className={`block w-2.5 h-2.5 rounded-full ${cor} ${planoStatus.bloqueado ? 'animate-pulse' : ''}`} />
    </button>
  );
};

// Remove acento/caixa pra busca não depender de digitar exatamente igual ao
// cadastro ("acai" encontra "Açaí").
const normalizar = (s) => (s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Busca rápida de produtos na topbar — carrega a lista completa (mesma rota
// GET /produtos da tela de Produtos, que já filtra client-side) só na primeira
// vez que o usuário abre a busca, e reusa o cache enquanto o header não remonta.
const BuscaRapidaProdutos = () => {
  const navigate = useNavigate();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState('');
  const [cache, setCache] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(null);
  const ref = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onClickFora = (e) => { if (ref.current && !ref.current.contains(e.target)) setAberto(false); };
    const onEsc = (e) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('mousedown', onClickFora);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onClickFora);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  const abrir = () => {
    setAberto(true);
    setTimeout(() => inputRef.current?.focus(), 0);
    if (!cache && !carregando) {
      setCarregando(true);
      setErro(null);
      getMeusProdutos()
        .then((r) => setCache(r.produtos ?? []))
        .catch((e) => { setCache([]); setErro(e.message ?? 'Erro ao carregar produtos'); })
        .finally(() => setCarregando(false));
    }
  };

  const selecionar = (p) => {
    setAberto(false);
    setTexto('');
    navigate('/restaurante/produtos', { state: { editarProdutoId: p.id } });
  };

  // Qualquer palavra digitada, em qualquer ordem, precisa aparecer no nome
  // (cada palavra é um AND — "x burger" acha "X-Burger", "burger x" também).
  const palavras = normalizar(texto).trim().split(/\s+/).filter(Boolean);
  const resultados = palavras.length && cache
    ? cache.filter((p) => { const nome = normalizar(p.name); return palavras.every((w) => nome.includes(w)); }).slice(0, 8)
    : [];

  return (
    <div ref={ref} className="relative">
      <button onClick={abrir} title="Buscar produto"
        className="p-2 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] text-[#27272A] dark:text-[#F4F4F5]">
        <Icon name="Search" size={18} />
      </button>
      {aberto && (
        <div className="absolute right-0 top-full mt-2 w-72 bg-white dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#3F3F46] rounded-lg shadow-lg z-50 overflow-hidden">
          <div className="p-2 border-b border-[#E4E4E7] dark:border-[#3F3F46] flex items-center gap-2">
            <Icon name="Search" size={15} className="text-[#71717A] dark:text-[#A1A1AA] flex-shrink-0" />
            <input
              ref={inputRef}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Nome do produto..."
              className="w-full bg-transparent text-sm outline-none text-[#18181B] dark:text-[#F4F4F5]"
            />
          </div>
          <div className="max-h-72 overflow-y-auto">
            {carregando && <p className="p-3 text-xs text-[#71717A] dark:text-[#A1A1AA]">Carregando produtos...</p>}
            {!carregando && erro && (
              <p className="p-3 text-xs text-red-600 dark:text-red-400">{erro}</p>
            )}
            {!carregando && !erro && palavras.length > 0 && resultados.length === 0 && (
              <p className="p-3 text-xs text-[#71717A] dark:text-[#A1A1AA]">Nenhum produto encontrado.</p>
            )}
            {resultados.map((p) => (
              <button key={p.id} onClick={() => selecionar(p)}
                className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[#F4F4F5] dark:hover:bg-[#27272A]">
                {p.image_url
                  ? <img src={p.image_url} alt="" className="w-8 h-8 rounded object-cover flex-shrink-0" />
                  : <div className="w-8 h-8 rounded bg-[#F4F4F5] dark:bg-[#27272A] flex items-center justify-center flex-shrink-0"><Icon name="Package" size={14} className="text-[#A1A1AA]" /></div>}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-[#18181B] dark:text-[#F4F4F5] truncate">{p.name}</span>
                  <span className="block text-xs text-[#71717A] dark:text-[#A1A1AA]">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(p.price ?? 0)}
                    {' · '}{p.quantidade_estoque ?? 0} em estoque
                    {!p.is_active && ' · inativo'}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const RestauranteHeader = ({ active, title, subtitle, onRefresh, ajudaCategoria }) => {
  const navigate = useNavigate();
  const { signOut, planoStatus } = useAuth();
  const slugLoja = useMinhaLojaSlug();
  const logoUrl = useMinhaLojaLogo();
  const { moduloDelivery, moduloSalao, moduloServicos, moduloGdoor, tipoRestaurante, moduloAssistenteIa } = useModulosEmpresa();
  const pendentesMotoboy = useSolicitacoesMotoboyCount();
  const pendentesServicos = useSolicitacoesServicoCount();
  const pendenciaCadastro = usePendenciaCadastroEstabelecimento();
  const pendentesPorPath = {
    '/restaurante/motoboys': pendentesMotoboy,
    '/restaurante/servicos': pendentesServicos,
  };
  const pontosPreparoLinks = usePontosPreparoLinks();
  const { favoritos, toggleFavorito, isFavorito, mostrarNomes, toggleMostrarNomes } = useRestauranteFavoritos();
  const [sidebarAberto, setSidebarAberto] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const [atualizando, setAtualizando] = useState(false);

  // Botão de atualizar dados sem recarregar a página inteira — o spin mínimo de
  // 400ms é só feedback visual, mesmo se o onRefresh do caller for instantâneo.
  const handleRefresh = async () => {
    if (!onRefresh || atualizando) return;
    setAtualizando(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setAtualizando(false), 400);
    }
  };

  const links = getRestauranteNavLinks(moduloDelivery, moduloSalao, moduloServicos, moduloGdoor, pontosPreparoLinks, tipoRestaurante, moduloAssistenteIa);
  const linksFavoritos = links.filter((l) => favoritos.includes(l.path));

  return (
    <>
      <header className="sticky top-0 z-40 bg-white dark:bg-[#18181B] border-b border-[#E4E4E7] dark:border-[#3F3F46] px-6 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {logoUrl
            ? <img src={logoUrl} alt="" className="w-8 h-8 rounded-lg object-cover flex-shrink-0" />
            : <div className="w-8 h-8 rounded-lg bg-[#FF441F]/10 flex items-center justify-center flex-shrink-0"><Icon name="UtensilsCrossed" size={16} className="text-[#FF441F]" /></div>}
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5] truncate flex items-center gap-1.5">
              {title}
              {ajudaCategoria && <AjudaContextual categoria={ajudaCategoria} />}
            </h1>
            {subtitle && <p className="text-sm text-[#71717A] dark:text-[#A1A1AA] truncate">{subtitle}</p>}
          </div>
        </div>

        {linksFavoritos.length > 0 && (
          <div className="hidden md:flex items-center gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {linksFavoritos.map((l) => {
                const { icone, padding } = mostrarNomes ? { icone: 13, padding: 'px-3 py-1.5' } : tamanhoFavoritos(linksFavoritos.length);
                return (
                  <button key={l.path} onClick={() => navigate(l.path)} title={l.label}
                    className={`relative flex items-center gap-1.5 ${padding} text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${
                      l.path === active ? 'bg-[#FF441F] text-white' : 'bg-[#F4F4F5] dark:bg-[#27272A] text-[#27272A] dark:text-[#F4F4F5] hover:bg-[#E4E4E7] dark:hover:bg-[#3F3F46]'
                    }`}>
                    <Icon name={l.icon} size={icone} /> {mostrarNomes && l.label}
                    {pendentesPorPath[l.path] > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full">
                        {pendentesPorPath[l.path]}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button onClick={toggleMostrarNomes} title={mostrarNomes ? 'Mostrar só ícones' : 'Mostrar nomes'}
              className="p-1.5 rounded-full flex-shrink-0 text-[#71717A] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#27272A]">
              <Icon name={mostrarNomes ? 'ChevronsLeftRight' : 'ChevronsRightLeft'} size={13} />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 flex-shrink-0">
          <PlanoStatusDot planoStatus={planoStatus} onClick={() => navigate('/restaurante/plano')} />
          <BuscaRapidaProdutos />
          {onRefresh && (
            <button onClick={handleRefresh} disabled={atualizando} title="Atualizar dados"
              className="p-2 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] text-[#27272A] dark:text-[#F4F4F5] disabled:opacity-50">
              <Icon name="RefreshCw" size={18} className={atualizando ? 'animate-spin' : ''} />
            </button>
          )}
          <button onClick={() => navigate('/restaurante/config')} title="Configurações"
            className="hidden md:flex p-2 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] text-[#27272A] dark:text-[#F4F4F5]">
            <Icon name="Settings" size={18} />
          </button>
          <button onClick={() => navigate('/restaurante/meu-perfil')} title="Meu perfil"
            className="hidden md:flex p-2 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] text-[#27272A] dark:text-[#F4F4F5]">
            <Icon name="UserCircle" size={18} />
          </button>
          <ThemeToggle inline />
          <button onClick={() => setSidebarAberto(true)}
            className="hidden md:flex items-center gap-2 px-3 py-2 text-sm font-semibold rounded-lg text-[#27272A] dark:text-[#F4F4F5] hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] border border-[#E4E4E7] dark:border-[#3F3F46]">
            <Icon name="Menu" size={18} /> Menu
          </button>
          <button className="md:hidden p-2 rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#27272A] text-[#18181B] dark:text-[#F4F4F5]" onClick={() => setMenuAberto((v) => !v)}>
            <Icon name={menuAberto ? 'X' : 'Menu'} size={22} />
          </button>
        </div>
      </header>

      {planoStatus?.dias_atraso > 0 && !planoStatus?.bloqueado && (
        <button
          onClick={() => navigate('/restaurante/plano')}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-yellow-900 dark:text-yellow-200 bg-yellow-100 dark:bg-yellow-950/40 border-b border-yellow-200 dark:border-yellow-900 hover:bg-yellow-200/70 dark:hover:bg-yellow-950/60"
        >
          <Icon name="AlertTriangle" size={14} className="flex-shrink-0" />
          Assinatura vencida — vencimento em {fmtDataCurta(planoStatus.fatura_pendente_vencimento)}. Regularize para evitar o bloqueio do painel.
        </button>
      )}

      {/* Aviso permanente — sem botão de fechar, some sozinho quando a pendência
          for resolvida (vincular Telegram OU WhatsApp e/ou confirmar o pino do endereço). */}
      {pendenciaCadastro && (pendenciaCadastro.semNotificacao || pendenciaCadastro.semPino) && (
        <button
          onClick={() => navigate('/restaurante/config', { state: { aba: 'endereco' } })}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-100 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900 hover:bg-amber-200/70 dark:hover:bg-amber-950/60"
        >
          <Icon name="AlertTriangle" size={14} className="flex-shrink-0" />
          {pendenciaCadastro.semNotificacao && pendenciaCadastro.semPino
            ? 'Conecte o Telegram ou WhatsApp do estabelecimento e confirme o pino do endereço no mapa — clique pra resolver.'
            : pendenciaCadastro.semNotificacao
            ? 'Conecte o Telegram ou WhatsApp do estabelecimento pra receber os avisos — clique pra resolver.'
            : 'Confirme o pino do endereço no mapa pra garantir a entrega no lugar certo — clique pra resolver.'}
        </button>
      )}

      <AnimatePresence>
        {menuAberto && (
          <MobileMenu
            links={links}
            currentPath={active}
            pendentesPorPath={pendentesPorPath}
            slugLoja={slugLoja}
            onNavigate={(path) => { navigate(path); setMenuAberto(false); }}
            onMeuPerfil={() => { navigate('/restaurante/meu-perfil'); setMenuAberto(false); }}
            onSair={async () => { await signOut(); navigate('/customer-registration-login'); }}
          />
        )}
      </AnimatePresence>

      <RestauranteSidebar
        open={sidebarAberto}
        onClose={() => setSidebarAberto(false)}
        links={links}
        activePath={active}
        pendentesPorPath={pendentesPorPath}
        slugLoja={slugLoja}
        onSair={async () => { await signOut(); navigate('/customer-registration-login'); }}
        onMeuPerfil={() => { navigate('/restaurante/meu-perfil'); setSidebarAberto(false); }}
        isFavorito={isFavorito}
        onToggleFavorito={toggleFavorito}
      />
    </>
  );
};

export default RestauranteHeader;
