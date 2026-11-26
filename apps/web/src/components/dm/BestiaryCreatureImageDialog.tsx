import { useEffect, useState } from 'react';
import {
  OrdemBestiaryTemplate,
  SAH_THREAT_RULES_REF,
} from '@totalrpg/shared';
import { updateBestiaryTemplateImage, updateCampaignBestiaryImage } from '../../services/api';
import { ImageUploadField } from '../ImageUploadField';
import { Dialog } from '../ui/Dialog';
import { ElementBadge } from '../ui/ElementBadge';
import { Icon } from '../ui/Icon';

export type BestiaryImageScope = 'table' | 'default';

interface BestiaryCreatureImageDialogProps {
  template: OrdemBestiaryTemplate | null;
  /** Mesa atual: sem ela, só o admin pode salvar (imagem padrão). */
  campaignId?: string;
  /** Imagem padrão do Bestiário (definida pelo admin) e imagem só desta mesa. */
  defaultImageUrl?: string;
  tableImageUrl?: string;
  isAdmin?: boolean;
  recentImages?: string[];
  onClose: () => void;
  onSaved: (
    templateId: string,
    newImageUrl: string | undefined,
    scope: BestiaryImageScope
  ) => Promise<void> | void;
}

export function BestiaryCreatureImageDialog({
  template,
  campaignId,
  defaultImageUrl,
  tableImageUrl,
  isAdmin = false,
  recentImages,
  onClose,
  onSaved,
}: BestiaryCreatureImageDialogProps) {
  const canEditTable = Boolean(campaignId);
  const [scope, setScope] = useState<BestiaryImageScope>(canEditTable ? 'table' : 'default');
  const [draftUrl, setDraftUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const currentScopeUrl = scope === 'table' ? tableImageUrl : defaultImageUrl;

  useEffect(() => {
    if (template) {
      const initialScope: BestiaryImageScope = canEditTable ? 'table' : 'default';
      setScope(initialScope);
      setDraftUrl((initialScope === 'table' ? tableImageUrl : defaultImageUrl) || '');
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template]);

  function changeScope(next: BestiaryImageScope) {
    setScope(next);
    setDraftUrl((next === 'table' ? tableImageUrl : defaultImageUrl) || '');
    setError('');
  }

  async function handlePersist(nextUrl: string | null) {
    if (!template) return;
    if (scope === 'default' && !isAdmin) {
      setError('Apenas administradores podem alterar a imagem padrão do Bestiário.');
      return;
    }
    if (scope === 'table' && !campaignId) return;
    setBusy(true);
    setError('');
    try {
      const clean = nextUrl ? nextUrl.trim() : '';
      if (scope === 'table') {
        await updateCampaignBestiaryImage(campaignId!, template.id, clean || null);
      } else {
        await updateBestiaryTemplateImage(template.id, clean || null, template.name);
      }
      await onSaved(template.id, clean || undefined, scope);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar imagem da criatura.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(template)}
      onClose={() => !busy && onClose()}
      size="md"
      title={template ? `Imagem de ${template.name}` : 'Imagem da Criatura'}
      description={
        scope === 'table'
          ? 'A imagem vale só para esta mesa e substitui a imagem padrão do Bestiário. Remover volta para a imagem padrão.'
          : 'Imagem padrão do Bestiário: aparece em todas as mesas que não definiram uma imagem própria.'
      }
      footer={
        <>
          {error && (
            <p role="alert" className="mr-auto text-xs text-red-300 flex items-center gap-1.5">
              <Icon name="warning" size={14} /> {error}
            </p>
          )}
          {currentScopeUrl && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handlePersist(null)}
              className="trpg-btn-danger mr-auto"
            >
              <Icon name="trash" size={14} /> {scope === 'table' ? 'Voltar à imagem padrão' : 'Remover imagem padrão'}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="trpg-btn-quiet"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => handlePersist(draftUrl)}
            className="trpg-btn-primary"
          >
            <Icon name="save" size={15} /> {busy ? 'Salvando…' : 'Salvar imagem'}
          </button>
        </>
      }
    >
      {template && (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3">
            {draftUrl ? (
              <img
                src={draftUrl}
                alt={template.name}
                className="w-20 h-20 rounded-xl object-cover border border-zinc-700 bg-zinc-900 shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/70 flex items-center justify-center text-zinc-500 shrink-0">
                <Icon name="ghost" size={26} />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span className="px-2 py-0.5 rounded bg-red-950 text-red-200 border border-red-800 text-[11px] font-mono font-bold">
                  VD {template.vd}
                </span>
                <ElementBadge element={template.element} />
              </div>
              <p className="text-base font-bold text-zinc-100 truncate">{template.name}</p>
              <p className="text-xs text-zinc-400">
                {template.creatureType} • {template.size} • {template.subGroup}
              </p>
            </div>
          </div>

          {isAdmin && canEditTable && (
            <div className="flex gap-1.5" role="group" aria-label="Onde salvar a imagem">
              {(['table', 'default'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={scope === opt}
                  onClick={() => changeScope(opt)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                    scope === opt
                      ? 'bg-amber-600 text-white border-amber-400'
                      : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-zinc-500'
                  }`}
                >
                  {opt === 'table' ? 'Só nesta mesa' : 'Imagem padrão (todas as mesas)'}
                </button>
              ))}
            </div>
          )}

          <ImageUploadField
            label="Enviar do computador, colar (Ctrl+V) ou arrastar"
            value={draftUrl}
            onChange={setDraftUrl}
            recentImages={recentImages}
          />

          <label className="block">
            <span className="block text-[10px] uppercase text-zinc-400 font-bold mb-1">
              Ou cole uma URL direta da imagem
            </span>
            <input
              type="text"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="https://... ou /uploads/..."
              className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white"
            />
          </label>
        </div>
      )}
    </Dialog>
  );
}

export function SahThreatRulesReferenceBar() {
  const [open, setOpen] = useState(false);

  return (
    <div className="bg-zinc-950/80 border border-zinc-800 rounded-xl px-3.5 py-2.5 flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center justify-between gap-2 text-left text-xs font-bold text-zinc-300 hover:text-white cursor-pointer"
      >
        <span className="flex items-center gap-2">
          <Icon name="book" size={14} />
          <span>Regras Adicionais de Ameaças — Invisibilidade & Recarga (SaH, p. 125)</span>
        </span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={15} />
      </button>

      {open && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-zinc-800/80">
          {SAH_THREAT_RULES_REF.map((rule) => (
            <div
              key={rule.id}
              className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-300 leading-relaxed"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <strong className="text-amber-300 font-bold">{rule.name}</strong>
                <span className="text-[10px] font-mono text-zinc-500">SaH p. {rule.page}</span>
              </div>
              <p className="text-[11px] text-zinc-300">{rule.summary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
