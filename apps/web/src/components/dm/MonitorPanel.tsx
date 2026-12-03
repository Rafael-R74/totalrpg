import { useMemo, useState } from 'react';
import { MonitorDirectorState, CampaignMerchant } from '@totalrpg/shared';
import { ImageUploadField } from '../ImageUploadField';
import { MonitorScenes } from './MonitorScenes';
import { MonitorMirror } from './MonitorMirror';
import { MonitorAtmosphereControl } from './MonitorAtmosphereControl';

import { Icon } from '../ui/Icon';
interface MonitorDirectorPanelProps {
  campaignId: string;
  director: MonitorDirectorState;
  merchants: CampaignMerchant[];
  onChangeDirector: (updated: MonitorDirectorState) => void;
  /** Encerra combate, fecha loja/projeção/post-its e limpa a TV, sem recarregar a janela */
  onResetMonitor?: () => void;
}

export function MonitorDirectorPanel({
  campaignId,
  director,
  merchants,
  onChangeDirector,
  onResetMonitor,
}: MonitorDirectorPanelProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  // Imagens já usadas na mesa: o mestre escolhe sem abrir o seletor de arquivos
  // (o navegador costuma tirar a TV da tela cheia quando esse seletor abre).
  const recentImages = useMemo(() => {
    const urls = [
      director.backgroundUrl,
      director.handoutImageUrl,
      director.activeProjection?.imageUrl,
      ...(director.scenePresets || []).map((s) => s.backgroundUrl),
    ].filter((u): u is string => Boolean(u));
    return Array.from(new Set(urls)).slice(0, 12);
  }, [director]);

  function handleOpenSecondMonitorWindow() {
    const url = `${window.location.origin}/?monitorCampaignId=${campaignId}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="trpg-card p-5 flex flex-col gap-5">
      <div className="flex flex-wrap justify-between items-center gap-4 border-b border-zinc-800 pb-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
            <Icon name="tv" size={18} /> Tela da TV
          </h3>
          <p className="text-sm text-zinc-400 mt-1 max-w-[60ch]">
            O que os jogadores veem: o grupo à esquerda, ameaças ou a loja à direita e suas projeções no centro.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onResetMonitor && (
            <button
              type="button"
              onClick={() => {
                setResetDone(false);
                setConfirmReset(true);
              }}
              className="trpg-btn-secondary"
            >
              <Icon name="refresh" size={17} /> Reiniciar TV
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenSecondMonitorWindow}
            className="trpg-btn-primary"
          >
            <Icon name="tv" size={17} /> Abrir tela da TV
            <span className="text-xs font-normal opacity-80">em nova janela</span>
          </button>
        </div>
      </div>

      {confirmReset && (
        <div className="border border-zinc-600 bg-zinc-900 rounded-xl p-4 flex flex-col gap-3" role="alert">
          <div>
            <p className="text-sm font-semibold text-zinc-100">Reiniciar a TV?</p>
            <p className="text-sm text-zinc-400 mt-1 max-w-[70ch]">
              Encerra o combate (ordem de turnos e ameaças), fecha a loja, a projeção e os post-its da TV, limpa as
              rolagens e volta para a tela padrão. Os personagens dos jogadores e as ambientações salvas continuam. A
              TV não recarrega nem sai da tela cheia.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="trpg-btn-danger trpg-btn-sm"
              onClick={() => {
                onResetMonitor?.();
                setConfirmReset(false);
                setResetDone(true);
              }}
            >
              <Icon name="refresh" size={15} /> Reiniciar TV
            </button>
            <button type="button" className="trpg-btn-quiet trpg-btn-sm" onClick={() => setConfirmReset(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {resetDone && !confirmReset && (
        <p className="text-sm text-zinc-300 flex items-center gap-2" role="status">
          <Icon name="check" size={15} /> TV reiniciada.
        </p>
      )}

      <MonitorMirror campaignId={campaignId} />

      {director.activeProjection && (
        <div className="bg-amber-950/40 border border-amber-700 p-4 rounded-xl flex flex-wrap justify-between items-center gap-4">
          <div>
            <span className="text-sm text-amber-200 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" /> Projetando na TV agora
            </span>
            <h4 className="text-lg font-semibold text-zinc-100">
              {director.activeProjection.title || 'Imagem sem título'}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => onChangeDirector({ ...director, activeProjection: null })}
            className="trpg-btn-secondary trpg-btn-sm"
          >
            <Icon name="x" size={15} /> Parar projeção
          </button>
        </div>
      )}

      {/* 1. REGRAS DE COMBATE E VISIBILIDADE DE PV DAS AMEAÇAS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-zinc-950 border border-zinc-800 p-4 rounded-xl">
        <div className="flex flex-col justify-between gap-2">
          <span className="text-xs font-bold text-zinc-300">
            <Icon name="swords" /> Turnos e ameaças no combate
          </span>
          <label className="flex items-center gap-2 text-sm text-zinc-200 cursor-pointer">
            <input
              type="checkbox"
              checked={director.showCombatTracker}
              onChange={(e) =>
                onChangeDirector({ ...director, showCombatTracker: e.target.checked })
              }
            />
            Mostrar a ordem de turnos e as ameaças durante o combate
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-zinc-300">
            <Icon name="ghost" /> Vida das ameaças na TV
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'narrative', label: 'Narrativo' },
                { id: 'exact', label: 'PV Exato' },
                { id: 'hidden', label: 'Oculto' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onChangeDirector({ ...director, enemyHpVisibility: opt.id })
                }
                className={`py-2 px-2 rounded-lg text-xs font-extrabold border transition cursor-pointer ${
                  director.enemyHpVisibility === opt.id
                    ? 'bg-zinc-800 border-zinc-500 text-zinc-100'
                    : 'bg-transparent border-zinc-800 text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* EFEITOS ANIMADOS NA TV */}
      <MonitorAtmosphereControl director={director} onChangeDirector={onChangeDirector} />

      {/* 2. SELETOR DE MERCADOR NA LATERAL DIREITA DO 2º MONITOR */}
      <div className="bg-zinc-950 border border-blue-900/50 p-4 rounded-xl flex flex-col gap-3">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-blue-400 uppercase">
            <Icon name="coins" /> Exibir Mercador no Lado Direito do 2º Monitor:
          </span>
          {director.activeMerchantId && (
            <button
              type="button"
              onClick={() => onChangeDirector({ ...director, activeMerchantId: null })}
              className="px-3 py-1 bg-zinc-800 hover:bg-red-900 text-zinc-300 hover:text-white rounded-lg text-xs font-bold cursor-pointer"
            >
              Fechar Loja na TV
            </button>
          )}
        </div>

        {merchants.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Nenhum mercador criado na aba "<Icon name="backpack" /> Itens & Mercadores".
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {merchants.map((m) => {
              const isSelected = director.activeMerchantId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    onChangeDirector({
                      ...director,
                      activeMerchantId: isSelected ? null : m.id,
                    })
                  }
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 border-blue-300 text-white shadow'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon name="coins" /> {m.name} ({m.stock.length} itens) {isSelected ? '• NA TV' : ''}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. AMBIENTAÇÕES SALVAS */}
      <MonitorScenes director={director} onChangeDirector={onChangeDirector} recentImages={recentImages} />

      {/* 4. PROJEÇÃO DE IMAGEM LIVRE */}
      <div className="grid grid-cols-1">
        <div className="bg-zinc-950 border border-purple-900/50 p-4 rounded-xl flex flex-col justify-between gap-3">
          <span className="text-xs font-bold text-purple-400 uppercase">
            Projetar Imagem / Mapa / Pista Livre
          </span>
          <input
            type="text"
            value={director.handoutTitle || ''}
            onChange={(e) => onChangeDirector({ ...director, handoutTitle: e.target.value })}
            placeholder="Título da pista ou mapa (vazio = só a imagem)"
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-white"
          />
          <ImageUploadField
            label="Arquivo de Imagem da Pista / Mapa"
            value={director.handoutImageUrl || ''}
            onChange={(newUrl) => onChangeDirector({ ...director, handoutImageUrl: newUrl })}
            recentImages={recentImages}
          />
          <button
            type="button"
            onClick={() =>
              onChangeDirector({
                ...director,
                activeProjection: {
                  type: 'handout',
                  id: 'custom-handout',
                  // Sem título: o 2º monitor mostra só a imagem, sem moldura nem textos.
                  title: (director.handoutTitle || '').trim(),
                  description: director.handoutText,
                  imageUrl: director.handoutImageUrl,
                },
              })
            }
            className="w-full py-2 bg-purple-700 hover:bg-purple-600 text-white rounded-xl text-xs font-extrabold cursor-pointer"
          >
            <Icon name="monitor" /> Projetar Imagem no 2º Monitor
          </button>
        </div>
      </div>
    </div>
  );
}