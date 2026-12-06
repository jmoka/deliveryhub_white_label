import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  getMeusProdutos, criarProduto, editarProduto, deletarProduto, toggleProduto,
  getMinhasCategorias, getCategoriasGlobais, criarCategoria, deletarCategoria, editarCategoria,
  getTagsPublicas, listarImpressoras, getAparencia, updateAparencia, importarProdutos,
  listarAdicionais,
} from '../../services/restauranteService';
import Icon from '../../components/AppIcon';
import ImageUpload from '../../components/ui/ImageUpload';
import { useModulosEmpresa } from '../../hooks/useModulosEmpresa';
import RestauranteHeader from '../../components/restaurante/RestauranteHeader';

const fmt = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v ?? 0);

const EMPTY_FORM = { name: '', description: '', price: '', preco_promo: '', image_url: '', category_id: '', grupo_id: '', tags: [], destaque: false, impressora_id: '', quantidade_estoque: '', preco_custo: '', quantidade_minima: '', frete_embutido: false, frete_embutido_tipo: 'fixo', frete_embutido_valor_fixo: '', frete_embutido_percentual: '', frete_embutido_valor_km: '', adicionais_ids: [] };

const JSON_FORMATO_EXEMPLO = JSON.stringify([
  {
    name: 'X-Burger',
    description: 'Pão, hambúrguer, queijo e salada',
    price: 25.90,
    category: 'Lanches',
    preco_promo: null,
    image_url: null,
    quantidade_estoque: 0,
    preco_custo: 0,
    quantidade_minima: 0,
    destaque: false,
    tags: [],
  },
  {
    name: 'Coca-Cola 350ml',
    price: 6.5,
    category: 'Bebidas',
  },
], null, 2);

const TagBadge = ({ slug, tagsMap }) => {
  const t = tagsMap[slug];
  if (!t) return <span className="text-xs px-1.5 py-0.5 rounded font-bold bg-gray-100 dark:bg-gray-950/40 text-gray-600 dark:text-gray-400">{slug}</span>;
  return <span className="text-xs px-1.5 py-0.5 rounded font-bold bg-orange-100 dark:bg-orange-950/40 text-orange-700 dark:text-orange-400">{t.name}</span>;
};

const RestauranteProdutos = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [produtos, setProdutos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [categoriasGlobais, setCategoriasGlobais] = useState([]);
  const [tagsDisponiveis, setTagsDisponiveis] = useState([]); // tags não-auto do admin
  const [impressoras, setImpressoras] = useState([]);
  const [adicionaisDisponiveis, setAdicionaisDisponiveis] = useState([]);
  const { moduloDelivery, moduloSalao, moduloGdoor, carregado, permiteFreteEmbutido } = useModulosEmpresa();
  const [novaCategoria, setNovaCategoria] = useState('');
  const [criandoCateg, setCriandoCateg] = useState(false);
  const [novaCategoriaModal, setNovaCategoriaModal] = useState('');
  const [criandoCategModal, setCriandoCategModal] = useState(false);
  // null | 'category_id' | 'grupo_id' — qual campo do form recebe a categoria própria criada
  const [categoriaModalAlvo, setCategoriaModalAlvo] = useState(null);
  const [deletandoCateg, setDeletandoCateg] = useState(null);
  const [editandoCategId, setEditandoCategId] = useState(null);
  const [editCategNome, setEditCategNome] = useState('');
  const [salvandoCateg, setSalvandoCateg] = useState(false);
  const [showCategPanel, setShowCategPanel] = useState(false);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [salvando, setSalvando] = useState(false);
  const [deletando, setDeletando] = useState(null);
  const [adicionandoCarrossel, setAdicionandoCarrossel] = useState(null);
  const [busca, setBusca] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('todos');
  const [filtroEstoque, setFiltroEstoque] = useState('todos');
  const [showImportModal, setShowImportModal] = useState(false);
  const [showFormatoModal, setShowFormatoModal] = useState(false);
  const [jsonImport, setJsonImport] = useState('');
  const [erroImport, setErroImport] = useState(null);
  const [importando, setImportando] = useState(false);
  const [resultadoImport, setResultadoImport] = useState(null);
  const [copiadoFormato, setCopiadoFormato] = useState(false);
  const [viewMode, setViewMode] = useState('cards');
  const [editCell, setEditCell] = useState(null); // { id, campo }
  const [editValue, setEditValue] = useState('');
  const [salvandoCell, setSalvandoCell] = useState(null); // `${id}-${campo}`

  const carregar = () => {
    setLoading(true);
    Promise.all([getMeusProdutos(), getMinhasCategorias(), getCategoriasGlobais(), getTagsPublicas()])
      .then(([p, mine, global, tagsResp]) => {
        setProdutos(p.produtos ?? []);
        setCategorias(mine.categorias ?? []);
        setCategoriasGlobais(global.categorias ?? []);
        // Só tags manuais (is_auto=false) — restaurante pode atribuir
        setTagsDisponiveis((tagsResp.tags ?? []).filter((t) => !t.is_auto));
      })
      .catch((e) => setErro(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { carregar(); }, []);

  // Veio da busca rápida da topbar (RestauranteHeader) — abre o produto
  // direto no modal de edição e limpa o state pra não reabrir num refresh.
  useEffect(() => {
    const id = location.state?.editarProdutoId;
    if (!id || loading) return;
    const p = produtos.find((p) => p.id === id);
    if (p) abrirEditar(p);
    navigate(location.pathname, { replace: true, state: {} });
  }, [loading, produtos]);
  // Impressora do produto roteia pedido de delivery pro KDS certo (Cozinha/Bar/pontos
  // de preparo) — não é exclusivo de Salão, então busca sempre, independente do módulo.
  useEffect(() => { listarImpressoras().then(setImpressoras).catch(() => {}); }, []);
  useEffect(() => { listarAdicionais().then((r) => setAdicionaisDisponiveis(r.adicionais ?? [])).catch(() => {}); }, []);

  // Prestador 100% serviço não tem produto — a aba só faz sentido com algum
  // desses três módulos ativos (mesmo critério do link na nav, ver
  // restauranteNavLinks.getRestauranteNavLinks).
  if (carregado && !moduloDelivery && !moduloSalao && !moduloGdoor) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#18181B]">
        <RestauranteHeader active="/restaurante/produtos" title="Produtos" />
        <main className="p-6 max-w-2xl mx-auto">
          <div className="bg-white dark:bg-[#27272A] rounded-2xl border border-[#E4E4E7] dark:border-[#3F3F46] p-14 text-center">
            <Icon name="Lock" size={44} className="text-gray-300 dark:text-zinc-600 mx-auto mb-3" />
            <p className="font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1">Módulo não disponível neste plano</p>
            <p className="text-sm text-[#71717A] dark:text-[#A1A1AA]">
              A aba de Produtos só aparece com Delivery, Salão ou GDOOR ativos. Este plano é focado em Serviços.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const abrirNovo = () => {
    setEditando(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const abrirEditar = (p) => {
    setEditando(p);
    setForm({
      name: p.name ?? '',
      description: p.description ?? '',
      price: p.price != null ? String(p.price) : '',
      preco_promo: p.preco_promo != null ? String(p.preco_promo) : '',
      image_url: p.image_url ?? '',
      category_id: p.category_id != null ? String(p.category_id) : '',
      grupo_id: p.grupo_id != null ? String(p.grupo_id) : '',
      tags: Array.isArray(p.tags) ? p.tags : [],
      destaque: p.destaque ?? false,
      impressora_id: p.impressora_id != null ? String(p.impressora_id) : '',
      quantidade_estoque: p.quantidade_estoque != null ? String(p.quantidade_estoque) : '0',
      preco_custo: p.preco_custo != null ? String(p.preco_custo) : '',
      quantidade_minima: p.quantidade_minima != null ? String(p.quantidade_minima) : '0',
      frete_embutido: p.frete_embutido ?? false,
      frete_embutido_tipo: p.frete_embutido_tipo ?? 'fixo',
      frete_embutido_valor_fixo: p.frete_embutido_valor_fixo != null ? String(p.frete_embutido_valor_fixo) : '',
      frete_embutido_percentual: p.frete_embutido_percentual != null ? String(p.frete_embutido_percentual) : '',
      frete_embutido_valor_km: p.frete_embutido_valor_km != null ? String(p.frete_embutido_valor_km) : '',
      adicionais_ids: Array.isArray(p.adicionais_ids) ? p.adicionais_ids : [],
    });
    setShowModal(true);
  };

  const handleCriarCategoria = async (e) => {
    e.preventDefault();
    if (!novaCategoria.trim()) return;
    setCriandoCateg(true);
    try {
      const nova = await criarCategoria(novaCategoria.trim(), 'grupo');
      setCategorias((prev) => [...prev, nova].sort((a, b) => a.name.localeCompare(b.name)));
      setNovaCategoria('');
    } catch (err) {
      alert(err.message);
    } finally {
      setCriandoCateg(false);
    }
  };

  const handleCriarCategoriaModal = async (e) => {
    e.preventDefault();
    if (!novaCategoriaModal.trim() || !categoriaModalAlvo) return;
    setCriandoCategModal(true);
    try {
      const kind = categoriaModalAlvo === 'category_id' ? 'categoria' : 'grupo';
      const nova = await criarCategoria(novaCategoriaModal.trim(), kind);
      setCategorias((prev) => [...prev, nova].sort((a, b) => a.name.localeCompare(b.name)));
      setForm((f) => ({ ...f, [categoriaModalAlvo]: String(nova.id) }));
      setNovaCategoriaModal('');
      setCategoriaModalAlvo(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setCriandoCategModal(false);
    }
  };

  const renderCriarCategoriaBotao = (campo) => (
    <button
      type="button"
      onClick={() => { setCategoriaModalAlvo((v) => (v === campo ? null : campo)); setNovaCategoriaModal(''); }}
      title="Cadastrar categoria rápida"
      className="text-[#FF441F] hover:bg-[#FF441F]/10 rounded p-0.5 -mr-1"
    >
      <Icon name="Plus" size={15} />
    </button>
  );

  const renderCriarCategoriaLinha = (campo) => (
    categoriaModalAlvo === campo && (
      <div className="flex gap-1.5 mb-1.5">
        <input
          autoFocus
          value={novaCategoriaModal}
          onChange={(e) => setNovaCategoriaModal(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleCriarCategoriaModal(e); if (e.key === 'Escape') setCategoriaModalAlvo(null); }}
          placeholder="Nome da nova categoria"
          className="flex-1 border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-2 py-1.5 text-xs"
        />
        <button
          type="button"
          onClick={handleCriarCategoriaModal}
          disabled={criandoCategModal || !novaCategoriaModal.trim()}
          className="px-2.5 py-1.5 bg-[#FF441F] text-white rounded-lg text-xs font-medium disabled:opacity-50"
        >
          {criandoCategModal ? '...' : 'Criar'}
        </button>
      </div>
    )
  );

  const handleDeletarCategoria = async (cat) => {
    if (!window.confirm(`Deletar categoria "${cat.name}"? Os produtos ligados perderão esta categoria.`)) return;
    setDeletandoCateg(cat.id);
    try {
      await deletarCategoria(cat.id);
      setCategorias((prev) => prev.filter((c) => c.id !== cat.id));
    } catch (err) {
      alert(err.message);
    } finally {
      setDeletandoCateg(null);
    }
  };

  const iniciarEdicaoCategoria = (cat) => {
    setEditandoCategId(cat.id);
    setEditCategNome(cat.name);
  };

  const cancelarEdicaoCategoria = () => {
    setEditandoCategId(null);
    setEditCategNome('');
  };

  const handleSalvarCategoria = async (cat) => {
    const nome = editCategNome.trim();
    if (!nome || nome === cat.name) { cancelarEdicaoCategoria(); return; }
    setSalvandoCateg(true);
    try {
      const atualizada = await editarCategoria(cat.id, nome);
      setCategorias((prev) => prev.map((c) => (c.id === cat.id ? atualizada : c)).sort((a, b) => a.name.localeCompare(b.name)));
      cancelarEdicaoCategoria();
    } catch (err) {
      alert(err.message);
    } finally {
      setSalvandoCateg(false);
    }
  };

  const fecharModal = () => {
    setShowModal(false);
    setEditando(null);
    setForm(EMPTY_FORM);
  };

  const abrirImportModal = () => {
    setJsonImport('');
    setErroImport(null);
    setResultadoImport(null);
    setShowImportModal(true);
  };

  const fecharImportModal = () => {
    setShowImportModal(false);
    if (resultadoImport?.importados > 0) carregar();
  };

  const handleArquivoJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setJsonImport(String(reader.result ?? ''));
    reader.readAsText(file);
  };

  const copiarFormato = () => {
    navigator.clipboard?.writeText(JSON_FORMATO_EXEMPLO);
    setCopiadoFormato(true);
    setTimeout(() => setCopiadoFormato(false), 2000);
  };

  const handleImportar = async () => {
    setErroImport(null);
    let lista;
    try {
      lista = JSON.parse(jsonImport);
    } catch {
      setErroImport('JSON inválido. Confira o formato (veja o link "Ver formato padrão do JSON").');
      return;
    }
    if (!Array.isArray(lista) || lista.length === 0) {
      setErroImport('O JSON precisa ser uma lista com pelo menos um produto.');
      return;
    }
    setImportando(true);
    try {
      const resultado = await importarProdutos(lista);
      setResultadoImport(resultado);
    } catch (err) {
      setErroImport(err.message);
    } finally {
      setImportando(false);
    }
  };

  // Edição rápida de célula na visão em tabela (Preço, Estoque, Categoria, etc.)
  const CAMPOS_NUMERICOS = ['price', 'preco_promo', 'quantidade_estoque', 'quantidade_minima', 'preco_custo'];

  const iniciarEdicaoCelula = (produto, campo) => {
    if (salvandoCell) return;
    const valor = produto[campo];
    setEditValue(valor != null ? String(valor) : '');
    setEditCell({ id: produto.id, campo });
  };

  const cancelarEdicaoCelula = () => setEditCell(null);

  const salvarEdicaoCelula = async (produto, campo, valorForcado) => {
    const bruto = valorForcado !== undefined ? valorForcado : editValue;
    const valorOriginal = produto[campo];
    let novoValor;

    if (campo === 'name') {
      novoValor = bruto.trim();
      if (!novoValor) { cancelarEdicaoCelula(); return; }
    } else if (campo === 'category_id') {
      novoValor = bruto ? parseInt(bruto) : null;
      if (!novoValor) { cancelarEdicaoCelula(); return; }
    } else if (campo === 'impressora_id') {
      novoValor = bruto ? parseInt(bruto) : null;
    } else if (CAMPOS_NUMERICOS.includes(campo)) {
      if (String(bruto).trim() === '') {
        novoValor = campo === 'price' ? valorOriginal : (campo === 'preco_promo' ? null : 0);
      } else {
        const n = parseFloat(String(bruto).replace(',', '.'));
        if (Number.isNaN(n)) { cancelarEdicaoCelula(); return; }
        novoValor = n;
      }
    } else {
      novoValor = bruto;
    }

    if (String(valorOriginal ?? '') === String(novoValor ?? '')) { cancelarEdicaoCelula(); return; }

    const key = `${produto.id}-${campo}`;
    setSalvandoCell(key);
    try {
      const atualizado = await editarProduto(produto.id, { [campo]: novoValor });
      setProdutos((prev) => prev.map((p) => (p.id === produto.id ? atualizado : p)));
    } catch (e) {
      alert(e.message);
    } finally {
      setSalvandoCell(null);
      setEditCell(null);
    }
  };

  const handleCellKeyDown = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
    if (e.key === 'Escape') { e.preventDefault(); cancelarEdicaoCelula(); }
  };

  const toggleDestaqueCell = async (produto) => {
    const key = `${produto.id}-destaque`;
    setSalvandoCell(key);
    try {
      const atualizado = await editarProduto(produto.id, { destaque: !produto.destaque });
      setProdutos((prev) => prev.map((p) => (p.id === produto.id ? atualizado : p)));
    } catch (e) {
      alert(e.message);
    } finally {
      setSalvandoCell(null);
    }
  };

  const toggleTag = (tag) => {
    setForm((f) => ({
      ...f,
      tags: f.tags.includes(tag) ? f.tags.filter((t) => t !== tag) : [...f.tags, tag],
    }));
  };

  const toggleAdicional = (id) => {
    setForm((f) => ({
      ...f,
      adicionais_ids: f.adicionais_ids.includes(id) ? f.adicionais_ids.filter((a) => a !== id) : [...f.adicionais_ids, id],
    }));
  };

  const handleToggle = async (produto) => {
    try {
      const atualizado = await toggleProduto(produto.id, !produto.is_active);
      setProdutos((prev) => prev.map((p) => (p.id === produto.id ? { ...p, is_active: atualizado.is_active } : p)));
    } catch (e) {
      alert(e.message);
    }
  };

  const handleAdicionarAoCarrossel = async (produto) => {
    if (!produto.image_url) return;
    setAdicionandoCarrossel(produto.id);
    try {
      const aparencia = await getAparencia();
      const atual = aparencia?.carousel_images ?? [];
      if (atual.includes(produto.image_url)) {
        alert('Essa imagem já está no carrossel.');
        return;
      }
      await updateAparencia({ carousel_images: [...atual, produto.image_url] });
      alert('Imagem adicionada ao carrossel!');
    } catch (e) {
      alert(e.message ?? 'Não foi possível adicionar ao carrossel.');
    } finally {
      setAdicionandoCarrossel(null);
    }
  };

  const handleSalvar = async (e) => {
    e.preventDefault();
    if (!form.name || !form.price || !form.category_id) {
      alert('Nome, preço e categoria são obrigatórios');
      return;
    }
    setSalvando(true);
    const payload = {
      name: form.name,
      description: form.description || null,
      price: parseFloat(form.price),
      preco_promo: form.preco_promo ? parseFloat(form.preco_promo) : null,
      image_url: form.image_url || null,
      category_id: parseInt(form.category_id),
      grupo_id: form.grupo_id ? parseInt(form.grupo_id) : null,
      tags: form.tags,
      destaque: form.destaque,
      impressora_id: form.impressora_id ? parseInt(form.impressora_id) : null,
      quantidade_estoque: form.quantidade_estoque !== '' ? parseInt(form.quantidade_estoque) : 0,
      preco_custo: form.preco_custo !== '' ? parseFloat(form.preco_custo) : 0,
      quantidade_minima: form.quantidade_minima !== '' ? parseInt(form.quantidade_minima) : 0,
      adicionais_ids: form.adicionais_ids,
    };
    if (permiteFreteEmbutido) {
      payload.frete_embutido = form.frete_embutido;
      payload.frete_embutido_tipo = form.frete_embutido ? form.frete_embutido_tipo : null;
      payload.frete_embutido_valor_fixo = form.frete_embutido && form.frete_embutido_valor_fixo !== '' ? parseFloat(form.frete_embutido_valor_fixo) : null;
      payload.frete_embutido_percentual = form.frete_embutido && form.frete_embutido_percentual !== '' ? parseFloat(form.frete_embutido_percentual) : null;
      payload.frete_embutido_valor_km = form.frete_embutido && form.frete_embutido_valor_km !== '' ? parseFloat(form.frete_embutido_valor_km) : null;
    }
    try {
      if (editando) {
        const atualizado = await editarProduto(editando.id, payload);
        setProdutos((prev) => prev.map((p) => (p.id === editando.id ? atualizado : p)));
      } else {
        const novo = await criarProduto(payload);
        setProdutos((prev) => [...prev, novo]);
      }
      fecharModal();
    } catch (e) {
      alert(e.message);
    } finally {
      setSalvando(false);
    }
  };

  const handleDeletar = async (produto) => {
    if (!window.confirm(`Deletar "${produto.name}"? Esta ação não pode ser desfeita.`)) return;
    setDeletando(produto.id);
    try {
      await deletarProduto(produto.id);
      setProdutos((prev) => prev.filter((p) => p.id !== produto.id));
    } catch (e) {
      alert(e.message);
    } finally {
      setDeletando(null);
    }
  };

  const catMap = Object.fromEntries(
    [...categorias, ...categoriasGlobais].map((c) => [c.id, c.name])
  );
  // Categoria própria (campo "Categoria" do produto) e grupo próprio (campo
  // "Grupo"/cardápio impresso) usam a mesma tabela, diferenciados por `kind` —
  // linhas antigas sem kind são tratadas como grupo (única via de criação antes da separação).
  const categoriasProprias = categorias.filter((c) => c.kind === 'categoria');
  const gruposProprios = categorias.filter((c) => c.kind !== 'categoria');
  const impMap = Object.fromEntries(impressoras.map((i) => [i.id, i.nome]));
  const tagsMap = Object.fromEntries(tagsDisponiveis.map((t) => [t.slug, t]));
  // Identifica se alguma tag de promoção está ativa (slug contém 'promo')
  const temPromo = form.tags.some((s) => s.includes('promo'));

  // Célula editável genérica (texto/número) da visão em tabela
  const renderEditableCell = (produto, campo, { numero = false, align = 'left', formatar } = {}) => {
    const emEdicao = editCell?.id === produto.id && editCell?.campo === campo;
    const salvando = salvandoCell === `${produto.id}-${campo}`;
    const valorAtual = produto[campo];

    if (emEdicao) {
      return (
        <input
          autoFocus
          type={numero ? 'number' : 'text'}
          step={numero ? '0.01' : undefined}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={() => salvarEdicaoCelula(produto, campo)}
          onKeyDown={handleCellKeyDown}
          className={`w-full min-w-0 border border-[#FF441F] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded px-1.5 py-1 text-xs ${align === 'right' ? 'text-right' : ''}`}
        />
      );
    }

    return (
      <button
        type="button"
        onClick={() => iniciarEdicaoCelula(produto, campo)}
        disabled={!!salvandoCell}
        title="Clique para editar"
        className={`w-full px-1.5 py-1 rounded hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46] text-xs ${align === 'right' ? 'text-right' : 'text-left'} ${salvando ? 'opacity-40' : ''}`}
      >
        {salvando ? '...' : formatar ? formatar(valorAtual) : (valorAtual != null ? valorAtual : '—')}
      </button>
    );
  };

  const renderCategoriaCell = (produto) => {
    const emEdicao = editCell?.id === produto.id && editCell?.campo === 'category_id';
    const salvando = salvandoCell === `${produto.id}-category_id`;

    if (emEdicao) {
      return (
        <select
          autoFocus
          value={editValue}
          onChange={(e) => { setEditValue(e.target.value); salvarEdicaoCelula(produto, 'category_id', e.target.value); }}
          onBlur={cancelarEdicaoCelula}
          className="w-full min-w-0 border border-[#FF441F] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded px-1 py-1 text-xs"
        >
          {categoriasProprias.length > 0 && (
            <optgroup label="Minhas categorias">
              {categoriasProprias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          )}
          {categoriasGlobais.length > 0 && (
            <optgroup label="Categorias da plataforma">
              {categoriasGlobais.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          )}
        </select>
      );
    }

    return (
      <button
        type="button"
        onClick={() => iniciarEdicaoCelula(produto, 'category_id')}
        disabled={!!salvandoCell}
        title="Clique para editar"
        className={`w-full px-1.5 py-1 rounded hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46] text-xs text-left ${salvando ? 'opacity-40' : ''}`}
      >
        {salvando ? '...' : (catMap[produto.category_id] ?? 'Sem categoria')}
      </button>
    );
  };

  const renderImpressoraCell = (produto) => {
    const emEdicao = editCell?.id === produto.id && editCell?.campo === 'impressora_id';
    const salvando = salvandoCell === `${produto.id}-impressora_id`;

    if (emEdicao) {
      return (
        <select
          autoFocus
          value={editValue}
          onChange={(e) => { setEditValue(e.target.value); salvarEdicaoCelula(produto, 'impressora_id', e.target.value); }}
          onBlur={cancelarEdicaoCelula}
          className="w-full min-w-0 border border-[#FF441F] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded px-1 py-1 text-xs"
        >
          <option value="">Sem impressora</option>
          {impressoras.map((imp) => (
            <option key={imp.id} value={imp.id}>{imp.nome}{imp.setor ? ` (${imp.setor})` : ''}</option>
          ))}
        </select>
      );
    }

    return (
      <button
        type="button"
        onClick={() => iniciarEdicaoCelula(produto, 'impressora_id')}
        disabled={!!salvandoCell}
        title="Clique para editar"
        className={`w-full px-1.5 py-1 rounded hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46] text-xs text-left ${salvando ? 'opacity-40' : ''}`}
      >
        {salvando ? '...' : (impMap[produto.impressora_id] ?? '—')}
      </button>
    );
  };

  const produtosFiltrados = produtos.filter((p) => {
    if (busca.trim() && !p.name.toLowerCase().includes(busca.trim().toLowerCase())) return false;
    if (filtroCategoria && String(p.category_id) !== filtroCategoria) return false;
    if (filtroStatus === 'ativos' && !p.is_active) return false;
    if (filtroStatus === 'inativos' && p.is_active) return false;
    if (filtroEstoque === 'sem_estoque' && (p.quantidade_estoque ?? 0) > 0) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#18181B]">
      <RestauranteHeader active="/restaurante/produtos" title="Produtos" ajudaCategoria="produtos-cardapio" />

      <main className={`p-6 mx-auto ${viewMode === 'tabela' ? 'max-w-[85%]' : 'max-w-4xl'}`}>
        {erro && <p className="text-red-600 dark:text-red-400 mb-4 text-sm">{erro}</p>}

        {/* Painel de categorias do restaurante */}
        <div className="bg-white dark:bg-[#27272A] rounded-xl border border-[#E4E4E7] dark:border-[#3F3F46] mb-5">
          <button
            type="button"
            onClick={() => setShowCategPanel((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-3.5 text-left"
          >
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] text-sm">Meus Grupos (categorias próprias)</span>
              <span className="text-xs text-[#71717A] dark:text-[#A1A1AA] bg-[#F4F4F5] dark:bg-[#3F3F46] px-2 py-0.5 rounded-full">{gruposProprios.length}</span>
            </div>
            <span className="text-[#71717A] dark:text-[#A1A1AA] text-xs">{showCategPanel ? '▲' : '▼'}</span>
          </button>

          {showCategPanel && (
            <div className="px-5 pb-4 border-t border-[#F4F4F5] dark:border-[#3F3F46]">
              <p className="text-xs text-[#71717A] dark:text-[#A1A1AA] mt-3">
                Ex.: "PF", "Prato Executivo", "Refeição p/ 2 pessoas" — usado como grupo no cardápio impresso (agrupa as categorias da plataforma dentro de cada um).
              </p>
              {/* Criar nova */}
              <form onSubmit={handleCriarCategoria} className="flex gap-2 mt-3 mb-4">
                <input
                  value={novaCategoria}
                  onChange={(e) => setNovaCategoria(e.target.value)}
                  placeholder="Nome do novo grupo..."
                  className="flex-1 border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#FF441F]"
                />
                <button
                  type="submit"
                  disabled={criandoCateg || !novaCategoria.trim()}
                  className="px-4 py-2 text-sm bg-[#FF441F] text-white rounded-lg hover:bg-[#e03b1a] disabled:opacity-50"
                >
                  {criandoCateg ? '...' : '+ Criar'}
                </button>
              </form>

              {gruposProprios.length === 0 ? (
                <p className="text-xs text-[#71717A] dark:text-[#A1A1AA]">Nenhum grupo próprio ainda. Crie acima pra usar no cardápio impresso.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {gruposProprios.map((c) => (
                    editandoCategId === c.id ? (
                      <div key={c.id} className="flex items-center gap-1.5 bg-[#F4F4F5] dark:bg-[#3F3F46] rounded-full pl-3 pr-1.5 py-1">
                        <input
                          value={editCategNome}
                          onChange={(e) => setEditCategNome(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleSalvarCategoria(c); if (e.key === 'Escape') cancelarEdicaoCategoria(); }}
                          autoFocus
                          disabled={salvandoCateg}
                          className="text-sm bg-transparent text-[#27272A] dark:text-[#F4F4F5] outline-none w-32"
                        />
                        <button type="button" onClick={() => handleSalvarCategoria(c)} disabled={salvandoCateg}
                          className="text-emerald-600 dark:text-emerald-400 text-xs font-bold disabled:opacity-40">
                          ✓
                        </button>
                        <button type="button" onClick={cancelarEdicaoCategoria} disabled={salvandoCateg}
                          className="text-[#A1A1AA] hover:text-red-500 dark:hover:text-red-400 text-sm leading-none disabled:opacity-40">
                          ×
                        </button>
                      </div>
                    ) : (
                      <div key={c.id} className="flex items-center gap-1.5 bg-[#F4F4F5] dark:bg-[#3F3F46] rounded-full px-3 py-1.5">
                        <span
                          onClick={() => iniciarEdicaoCategoria(c)}
                          title="Clique para renomear"
                          className="text-sm text-[#27272A] dark:text-[#F4F4F5] cursor-pointer hover:underline"
                        >
                          {c.name}
                        </span>
                        {c.total_produtos > 0 && (
                          <span className="text-[10px] text-[#71717A] dark:text-[#A1A1AA]">({c.total_produtos})</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeletarCategoria(c)}
                          disabled={deletandoCateg === c.id}
                          className="text-[#A1A1AA] hover:text-red-500 dark:hover:text-red-400 text-sm leading-none disabled:opacity-40"
                        >
                          ×
                        </button>
                      </div>
                    )
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-start justify-between flex-wrap mb-4 gap-3">
          <div className="flex items-center flex-wrap gap-3 pt-2">
            <h2 className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Produtos <span className="text-gray-400 font-normal">({produtosFiltrados.length}{produtosFiltrados.length !== produtos.length ? ` de ${produtos.length}` : ''})</span>
            </h2>
            <div className="flex border border-[#E4E4E7] dark:border-[#3F3F46] rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-3 py-1.5 text-xs font-medium ${viewMode === 'cards' ? 'bg-[#FF441F] text-white' : 'text-[#71717A] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46]'}`}
              >
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('tabela')}
                className={`px-3 py-1.5 text-xs font-medium ${viewMode === 'tabela' ? 'bg-[#FF441F] text-white' : 'text-[#71717A] dark:text-[#A1A1AA] hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46]'}`}
              >
                Tabela
              </button>
            </div>
          </div>
          <div className="text-right">
            <div className="flex flex-wrap justify-end gap-2">
              <button
                onClick={abrirImportModal}
                className="px-4 py-2 text-sm border border-[#E4E4E7] dark:border-[#3F3F46] text-[#27272A] dark:text-[#F4F4F5] rounded-lg hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46]"
              >
                Importar produtos (JSON)
              </button>
              <button
                onClick={abrirNovo}
                className="px-4 py-2 text-sm bg-[#FF441F] text-white rounded-lg hover:bg-[#e03b1a]"
              >
                + Novo produto
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowFormatoModal(true)}
              className="text-xs text-[#FF441F] hover:underline mt-1"
            >
              Ver formato padrão do JSON
            </button>
          </div>
        </div>

        {/* Filtros de consulta */}
        {produtos.length > 0 && (
          <div className="bg-white dark:bg-[#27272A] rounded-xl border border-[#E4E4E7] dark:border-[#3F3F46] p-3 mb-4 flex flex-col sm:flex-row gap-2">
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome..."
              className="flex-1 border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#FF441F]"
            />
            <select
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              className="border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
            >
              <option value="">Todas categorias</option>
              {categoriasProprias.length > 0 && (
                <optgroup label="Minhas categorias">
                  {categoriasProprias.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              )}
              {categoriasGlobais.length > 0 && (
                <optgroup label="Categorias da plataforma">
                  {categoriasGlobais.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <select
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
              className="border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
            >
              <option value="todos">Todos status</option>
              <option value="ativos">Ativos</option>
              <option value="inativos">Inativos</option>
            </select>
            <select
              value={filtroEstoque}
              onChange={(e) => setFiltroEstoque(e.target.value)}
              className="border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
            >
              <option value="todos">Todo estoque</option>
              <option value="sem_estoque">Sem estoque</option>
            </select>
            {(busca || filtroCategoria || filtroStatus !== 'todos' || filtroEstoque !== 'todos') && (
              <button
                type="button"
                onClick={() => { setBusca(''); setFiltroCategoria(''); setFiltroStatus('todos'); setFiltroEstoque('todos'); }}
                className="px-3 py-2 text-sm text-[#71717A] dark:text-[#A1A1AA] hover:text-[#27272A] dark:hover:text-[#F4F4F5] whitespace-nowrap"
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-4 border-[#FF441F] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : produtos.length === 0 ? (
          <div className="bg-white dark:bg-[#27272A] rounded-xl border p-12 text-center">
            <p className="text-gray-400 mb-3">Nenhum produto cadastrado</p>
            <button onClick={abrirNovo} className="text-sm text-[#FF441F] hover:underline">
              Criar primeiro produto →
            </button>
          </div>
        ) : produtosFiltrados.length === 0 ? (
          <div className="bg-white dark:bg-[#27272A] rounded-xl border p-12 text-center">
            <p className="text-gray-400">Nenhum produto encontrado com esse filtro</p>
          </div>
        ) : viewMode === 'tabela' ? (
          <div className="bg-white dark:bg-[#27272A] rounded-xl border border-[#E4E4E7] dark:border-[#3F3F46] overflow-x-auto">
            <p className="text-[11px] text-gray-400 px-3 pt-2">Clique em uma célula pra editar direto na lista. Enter ou clicar fora salva, Esc cancela.</p>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E4E4E7] dark:border-[#3F3F46] text-[#71717A] dark:text-[#A1A1AA]">
                  <th className="text-left font-medium px-2 py-2 whitespace-nowrap">Produto</th>
                  <th className="text-left font-medium px-2 py-2 whitespace-nowrap">Categoria</th>
                  <th className="text-right font-medium px-2 py-2 whitespace-nowrap">Preço</th>
                  <th className="text-right font-medium px-2 py-2 whitespace-nowrap">Preço promo</th>
                  <th className="text-right font-medium px-2 py-2 whitespace-nowrap">Custo</th>
                  <th className="text-right font-medium px-2 py-2 whitespace-nowrap">Estoque</th>
                  <th className="text-right font-medium px-2 py-2 whitespace-nowrap">Estoque mín.</th>
                  <th className="text-left font-medium px-2 py-2 whitespace-nowrap">Impressora</th>
                  <th className="text-center font-medium px-2 py-2 whitespace-nowrap">⭐</th>
                  <th className="text-center font-medium px-2 py-2 whitespace-nowrap">Status</th>
                  <th className="text-center font-medium px-2 py-2 whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody>
                {produtosFiltrados.map((p) => (
                  <tr key={p.id} className="border-b border-[#F4F4F5] dark:border-[#3F3F46] last:border-0 hover:bg-[#FAFAFA] dark:hover:bg-[#18181B]/50">
                    <td className="px-2 py-1 min-w-[160px]">{renderEditableCell(p, 'name')}</td>
                    <td className="px-2 py-1 min-w-[140px]">{renderCategoriaCell(p)}</td>
                    <td className="px-2 py-1 min-w-[90px]">{renderEditableCell(p, 'price', { numero: true, align: 'right', formatar: fmt })}</td>
                    <td className="px-2 py-1 min-w-[90px]">{renderEditableCell(p, 'preco_promo', { numero: true, align: 'right', formatar: (v) => (v != null ? fmt(v) : '—') })}</td>
                    <td className="px-2 py-1 min-w-[90px]">{renderEditableCell(p, 'preco_custo', { numero: true, align: 'right', formatar: fmt })}</td>
                    <td className="px-2 py-1 min-w-[70px]">{renderEditableCell(p, 'quantidade_estoque', { numero: true, align: 'right' })}</td>
                    <td className="px-2 py-1 min-w-[70px]">{renderEditableCell(p, 'quantidade_minima', { numero: true, align: 'right' })}</td>
                    <td className="px-2 py-1 min-w-[120px]">{renderImpressoraCell(p)}</td>
                    <td className="px-2 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => toggleDestaqueCell(p)}
                        disabled={salvandoCell === `${p.id}-destaque`}
                        className="text-sm"
                        title="Destacar produto"
                      >
                        {p.destaque ? '⭐' : '☆'}
                      </button>
                    </td>
                    <td className="px-2 py-1 text-center">
                      <button
                        onClick={() => handleToggle(p)}
                        className={`text-[10px] px-2 py-1 rounded-full font-medium whitespace-nowrap ${
                          p.is_active ? 'bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-950/40 text-gray-500 dark:text-gray-400'
                        }`}
                      >
                        {p.is_active ? 'Ativo' : 'Inativo'}
                      </button>
                    </td>
                    <td className="px-2 py-1 text-center whitespace-nowrap">
                      <button onClick={() => abrirEditar(p)} title="Editar completo (imagem, tags, descrição)" className="text-[#71717A] dark:text-[#A1A1AA] hover:text-[#FF441F] px-1">
                        ✎
                      </button>
                      <button
                        onClick={() => handleDeletar(p)}
                        disabled={deletando === p.id}
                        title="Deletar"
                        className="text-[#71717A] dark:text-[#A1A1AA] hover:text-red-500 dark:hover:text-red-400 px-1 disabled:opacity-50"
                      >
                        {deletando === p.id ? '...' : '🗑'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {produtosFiltrados.map((p) => (
              <div key={p.id} className="bg-white dark:bg-[#27272A] rounded-xl border p-4 flex gap-3 min-w-0">
                {p.image_url && (
                  <img src={p.image_url} alt={p.name} className="w-16 h-16 rounded-lg object-cover flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1 min-w-0">
                      <p className="font-medium text-gray-900 dark:text-gray-400 truncate">{p.name}</p>
                      {p.destaque && <span className="text-xs">⭐</span>}
                    </div>
                    <button
                      onClick={() => handleToggle(p)}
                      className={`text-xs px-2 py-1 rounded-full font-medium flex-shrink-0 ${
                        p.is_active ? 'bg-green-100 dark:bg-green-950/40 text-green-700 dark:text-green-400' : 'bg-gray-100 dark:bg-gray-950/40 text-gray-500 dark:text-gray-400'
                      }`}
                    >
                      {p.is_active ? 'Ativo' : 'Inativo'}
                    </button>
                  </div>
                  {p.description && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">{p.description}</p>}
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-sm font-semibold text-[#FF441F]">{fmt(p.price)}</p>
                    {p.tags?.includes('promo') && p.preco_promo && (
                      <p className="text-xs text-green-600 dark:text-green-400 font-semibold">{fmt(p.preco_promo)} promo</p>
                    )}
                  </div>
                  {Array.isArray(p.tags) && p.tags.length > 0 && (
                    <div className="flex gap-1 mt-1 flex-wrap">
                      {p.tags.map((t) => <TagBadge key={t} slug={t} tagsMap={tagsMap} />)}
                    </div>
                  )}
                  <p className="text-xs text-gray-400 mt-0.5">{catMap[p.category_id] ?? 'Sem categoria'}</p>
                  <p className={`text-xs mt-0.5 ${(p.quantidade_estoque ?? 0) <= 0 ? 'text-red-500 dark:text-red-400 font-semibold' : 'text-gray-400'}`}>
                    Estoque: {p.quantidade_estoque ?? 0}
                  </p>
                  <div className="flex gap-2 mt-2 flex-wrap">
                    <button
                      onClick={() => abrirEditar(p)}
                      className="text-xs px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#3F3F46] text-[#27272A] dark:text-[#F4F4F5] hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46]"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => handleAdicionarAoCarrossel(p)}
                      disabled={!p.image_url || adicionandoCarrossel === p.id}
                      title={!p.image_url ? 'Produto sem imagem cadastrada' : 'Adicionar imagem ao carrossel da vitrine'}
                      className="text-xs px-2.5 py-1 rounded-lg border border-[#E4E4E7] dark:border-[#3F3F46] text-[#27272A] dark:text-[#F4F4F5] hover:bg-[#F4F4F5] dark:hover:bg-[#3F3F46] disabled:opacity-40"
                    >
                      {adicionandoCarrossel === p.id ? '...' : 'Carrossel'}
                    </button>
                    <button
                      onClick={() => handleDeletar(p)}
                      disabled={deletando === p.id}
                      className="text-xs px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                    >
                      {deletando === p.id ? '...' : 'Deletar'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Modal criar / editar produto */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#27272A] rounded-2xl p-6 w-full max-w-md md:max-w-[85%] max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                {editando ? 'Editar Produto' : 'Novo Produto'}
              </h2>
              <button type="button" onClick={fecharModal} className="text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]">
                <Icon name="X" size={20} />
              </button>
            </div>
            <form onSubmit={handleSalvar} className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Nome *</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                  placeholder="Nome do produto"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Descrição</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                  rows={2}
                  placeholder="Descrição opcional"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Preço (R$) *</label>
                  <input
                    type="number" min="0" step="0.01"
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                    placeholder="0,00"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Estoque</label>
                  <input
                    type="number" min="0" step="1"
                    value={form.quantidade_estoque}
                    onChange={(e) => setForm((f) => ({ ...f, quantidade_estoque: e.target.value }))}
                    className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                    placeholder="0"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-400">Categoria *</label>
                    {renderCriarCategoriaBotao('category_id')}
                  </div>
                  {renderCriarCategoriaLinha('category_id')}
                  <select
                    value={form.category_id}
                    onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                    className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                    required
                  >
                    <option value="">Selecionar</option>
                    {categoriasProprias.length > 0 && (
                      <optgroup label="Minhas categorias">
                        {categoriasProprias.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </optgroup>
                    )}
                    {categoriasGlobais.length > 0 && (
                      <optgroup label="Categorias da plataforma">
                        {categoriasGlobais.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </optgroup>
                    )}
                    {/* Resguardo: categoria própria apagada ou vinda de um estado antigo
                        (antes da separação categoria/grupo) — mantém a opção visível
                        pra não sumir/resetar ao editar um produto já cadastrado. */}
                    {form.category_id
                      && !categoriasProprias.some((c) => String(c.id) === form.category_id)
                      && !categoriasGlobais.some((c) => String(c.id) === form.category_id) && (
                      <option value={form.category_id}>Categoria removida</option>
                    )}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-400">Grupo</label>
                    {renderCriarCategoriaBotao('grupo_id')}
                  </div>
                  {renderCriarCategoriaLinha('grupo_id')}
                  <select
                    value={form.grupo_id}
                    onChange={(e) => setForm((f) => ({ ...f, grupo_id: e.target.value }))}
                    className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="">Nenhum grupo</option>
                    {gruposProprios.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                    {/* Resguardo: grupo apagado — mantém a opção visível pra não
                        sumir/resetar ao editar um produto já cadastrado. */}
                    {form.grupo_id && !gruposProprios.some((c) => String(c.id) === form.grupo_id) && (
                      <option value={form.grupo_id}>Grupo removido</option>
                    )}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Preço de custo (R$)</label>
                  <input
                    type="number" min="0" step="0.01"
                    value={form.preco_custo}
                    onChange={(e) => setForm((f) => ({ ...f, preco_custo: e.target.value }))}
                    className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                    placeholder="0,00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Estoque mínimo</label>
                  <input
                    type="number" min="0" step="1"
                    value={form.quantidade_minima}
                    onChange={(e) => setForm((f) => ({ ...f, quantidade_minima: e.target.value }))}
                    className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                    placeholder="0"
                  />
                </div>
              </div>

              {permiteFreteEmbutido && (
                <div className="bg-gray-50 dark:bg-gray-950/40 border border-gray-200 dark:border-gray-800 rounded-lg p-3">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" checked={form.frete_embutido}
                      onChange={(e) => setForm((f) => ({ ...f, frete_embutido: e.target.checked }))}
                      className="w-4 h-4 accent-orange-500" />
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-400">Este produto tem frete embutido no preço</span>
                  </label>
                  <p className="text-xs text-gray-400 mt-1 mb-2">
                    Não muda o preço nem a comissão — é só pra você registrar quanto desse valor é repassado pro frete (caminhão próprio). Config individual deste produto, não usa nem mistura com a Comissão do Motoboy geral.
                  </p>

                  {form.frete_embutido && (
                    <>
                      <select
                        value={form.frete_embutido_tipo}
                        onChange={(e) => setForm((f) => ({ ...f, frete_embutido_tipo: e.target.value }))}
                        className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm mb-2"
                      >
                        <option value="fixo">Valor fixo por venda</option>
                        <option value="percentual">Percentual do preço</option>
                      </select>

                      {form.frete_embutido_tipo === 'fixo' && (
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 dark:text-gray-400">R$</span>
                          <input type="number" min="0" step="0.01"
                            value={form.frete_embutido_valor_fixo}
                            onChange={(e) => setForm((f) => ({ ...f, frete_embutido_valor_fixo: e.target.value }))}
                            placeholder="0,00"
                            className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg pl-9 pr-3 py-2 text-sm" />
                        </div>
                      )}

                      {form.frete_embutido_tipo === 'percentual' && (
                        <div className="relative">
                          <input type="number" min="0" max="100" step="0.01"
                            value={form.frete_embutido_percentual}
                            onChange={(e) => setForm((f) => ({ ...f, frete_embutido_percentual: e.target.value }))}
                            placeholder="Ex: 35"
                            className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm pr-8" />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 dark:text-gray-400">%</span>
                        </div>
                      )}

                      <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-800">
                        <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Valor por km excedente (opcional)</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 dark:text-gray-400">R$/km</span>
                          <input type="number" min="0" step="0.01"
                            value={form.frete_embutido_valor_km}
                            onChange={(e) => setForm((f) => ({ ...f, frete_embutido_valor_km: e.target.value }))}
                            placeholder="0,00"
                            className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg pl-16 pr-3 py-2 text-sm" />
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          Somado em cima do valor acima só quando a entrega passar do "KM incluso no frete" configurado na aba Entregadores — até lá, cobra só o {form.frete_embutido_tipo === 'percentual' ? 'percentual' : 'valor fixo'} normalmente.
                        </p>
                      </div>
                    </>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Impressora / setor</label>
                <select
                  value={form.impressora_id}
                  onChange={(e) => setForm((f) => ({ ...f, impressora_id: e.target.value }))}
                  className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                >
                  <option value="">Sem impressora</option>
                  {impressoras.map((imp) => (
                    <option key={imp.id} value={imp.id}>{imp.nome} ({imp.setor})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Imagem do produto</label>
                <ImageUpload
                  value={form.image_url}
                  onChange={(url) => setForm((f) => ({ ...f, image_url: url }))}
                  folder="produtos"
                  aspect="square"
                />
              </div>

              {/* Tags — multi-seleção (carregadas da API) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-2">Tags / Carrosseis (pode marcar várias)</label>
                {tagsDisponiveis.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">Nenhuma tag disponível. O admin precisa criar tags primeiro.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {tagsDisponiveis.map((t) => (
                      <button
                        key={t.slug}
                        type="button"
                        onClick={() => toggleTag(t.slug)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          form.tags.includes(t.slug)
                            ? 'bg-[#FF441F] text-white border-[#FF441F]'
                            : 'bg-white dark:bg-[#27272A] text-[#71717A] dark:text-[#A1A1AA] border-[#E4E4E7] dark:border-[#3F3F46] hover:border-[#FF441F]'
                        }`}
                      >
                        {t.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Adicionais — multi-seleção (carregados da API) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-2">Adicionais (pode marcar vários)</label>
                {adicionaisDisponiveis.length === 0 ? (
                  <p className="text-xs text-gray-400 italic">
                    Nenhum adicional cadastrado. Crie em <a href="/restaurante/adicionais" className="text-[#FF441F] hover:underline">Adicionais</a> no menu.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {adicionaisDisponiveis.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggleAdicional(a.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          form.adicionais_ids.includes(a.id)
                            ? 'bg-[#FF441F] text-white border-[#FF441F]'
                            : 'bg-white dark:bg-[#27272A] text-[#71717A] dark:text-[#A1A1AA] border-[#E4E4E7] dark:border-[#3F3F46] hover:border-[#FF441F]'
                        }`}
                      >
                        {a.name} {fmt(a.price)}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Preço promo — só aparece se tag promo ativa */}
              {temPromo && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Preço promocional (R$)</label>
                  <input
                    type="number" min="0" step="0.01"
                    value={form.preco_promo}
                    onChange={(e) => setForm((f) => ({ ...f, preco_promo: e.target.value }))}
                    className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-sm"
                    placeholder="Preço com desconto"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.destaque}
                  onChange={(e) => setForm((f) => ({ ...f, destaque: e.target.checked }))}
                  className="w-4 h-4 accent-[#FF441F]"
                />
                <span className="text-sm text-gray-700 dark:text-gray-400">⭐ Destacar produto</span>
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={fecharModal}
                  className="flex-1 py-2 text-sm border rounded-lg text-gray-700 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-950/40"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvando}
                  className="flex-1 py-2 text-sm bg-[#FF441F] text-white rounded-lg hover:bg-[#e03b1a] disabled:opacity-50"
                >
                  {salvando ? 'Salvando...' : editando ? 'Salvar Alterações' : 'Criar Produto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal formato padrão do JSON */}
      {showFormatoModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#27272A] rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5] mb-2">Formato padrão do JSON</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              Envie uma lista de produtos. Só <strong>name</strong>, <strong>price</strong> e <strong>category</strong> são obrigatórios — o resto é opcional.
              Se a categoria não existir ainda, ela é criada automaticamente. Produtos com nome igual a um já cadastrado
              (não importa maiúscula/minúscula) são ignorados na importação.
            </p>
            <pre className="bg-[#F4F4F5] dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] text-xs rounded-lg p-3 overflow-x-auto whitespace-pre">{JSON_FORMATO_EXEMPLO}</pre>
            <div className="flex gap-3 pt-4">
              <button
                type="button"
                onClick={() => setShowFormatoModal(false)}
                className="flex-1 py-2 text-sm border rounded-lg text-gray-700 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-950/40"
              >
                Fechar
              </button>
              <button
                type="button"
                onClick={copiarFormato}
                className="flex-1 py-2 text-sm bg-[#FF441F] text-white rounded-lg hover:bg-[#e03b1a]"
              >
                {copiadoFormato ? 'Copiado!' : 'Copiar exemplo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de importação */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-[#27272A] rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5] mb-4">Importar produtos (JSON)</h2>

            {!resultadoImport ? (
              <>
                <div className="mb-3">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-400 mb-1">Arquivo .json</label>
                  <input type="file" accept=".json,application/json" onChange={handleArquivoJson}
                    className="w-full text-sm text-gray-600 dark:text-gray-400" />
                </div>
                <p className="text-xs text-gray-400 mb-1">ou cole o JSON abaixo:</p>
                <textarea
                  value={jsonImport}
                  onChange={(e) => setJsonImport(e.target.value)}
                  rows={10}
                  placeholder="Cole aqui a lista de produtos em JSON..."
                  className="w-full border border-[#E4E4E7] dark:border-[#3F3F46] bg-white dark:bg-[#18181B] text-[#18181B] dark:text-[#F4F4F5] rounded-lg px-3 py-2 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowFormatoModal(true)}
                  className="text-xs text-[#FF441F] hover:underline mt-1"
                >
                  Ver formato padrão do JSON
                </button>
                {erroImport && <p className="text-xs text-red-600 dark:text-red-400 mt-2">{erroImport}</p>}
                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={fecharImportModal}
                    className="flex-1 py-2 text-sm border rounded-lg text-gray-700 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-950/40"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleImportar}
                    disabled={importando || !jsonImport.trim()}
                    className="flex-1 py-2 text-sm bg-[#FF441F] text-white rounded-lg hover:bg-[#e03b1a] disabled:opacity-50"
                  >
                    {importando ? 'Importando...' : 'Importar'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-[#18181B] dark:text-[#F4F4F5] mb-3">
                  <strong className="text-green-600 dark:text-green-400">{resultadoImport.importados}</strong> de {resultadoImport.total} produto(s) importado(s).
                </p>
                {resultadoImport.nomes_importados.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs font-semibold text-gray-700 dark:text-gray-400 mb-1">Importados:</p>
                    <ul className="text-xs text-gray-600 dark:text-gray-400 list-disc list-inside space-y-0.5">
                      {resultadoImport.nomes_importados.map((n) => <li key={n}>{n}</li>)}
                    </ul>
                  </div>
                )}
                {resultadoImport.ignorados.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 mb-1">Não importados ({resultadoImport.ignorados.length}):</p>
                    <ul className="text-xs text-gray-600 dark:text-gray-400 list-disc list-inside space-y-0.5">
                      {resultadoImport.ignorados.map((i, idx) => <li key={idx}>{i.name} — {i.motivo}</li>)}
                    </ul>
                  </div>
                )}
                <button
                  type="button"
                  onClick={fecharImportModal}
                  className="w-full py-2 text-sm bg-[#FF441F] text-white rounded-lg hover:bg-[#e03b1a] mt-2"
                >
                  Fechar
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default RestauranteProdutos;
