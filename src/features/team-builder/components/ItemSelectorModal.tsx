import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { X, Search, Backpack } from 'lucide-react';
import {
  fetchHoldableItemsIndex,
  fetchItemDetail,
} from '../../../services/pokeapi/endpoints';
import { ItemSprite } from '../../../components/pokemon/ItemSprite';
import { AsyncStateNotice } from '../../../components/feedback/AsyncStateNotice';
import {
  COMPETITIVE_ITEM_CATEGORY_LABELS,
  CompetitiveItemCategory,
  getCompetitiveItemCategory,
} from '../../../domain/constants/competitiveItems';

interface ItemSelectorModalProps {
  isOpen: boolean;
  currentItem: string | null;
  onClose: () => void;
  onSelectItem: (itemName: string | null) => void;
}

const CATEGORY_ORDER: CompetitiveItemCategory[] = [
  'all',
  'offensive',
  'defensive',
  'weather_setup',
  'berries',
  'species_mega',
];

export const ItemSelectorModal: React.FC<ItemSelectorModalProps> = ({
  isOpen,
  currentItem,
  onClose,
  onSelectItem,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CompetitiveItemCategory>('all');
  const [previewItemName, setPreviewItemName] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(48);
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setSelectedCategory('all');
      setPreviewItemName(currentItem);
      setVisibleLimit(48);
    }
  }, [isOpen, currentItem]);

  const { data: holdableItems = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['competitive-items-index'],
    queryFn: fetchHoldableItemsIndex,
    enabled: isOpen,
  });

  const { data: previewDetail, isLoading: isLoadingPreview, isError: isPreviewError, refetch: refetchPreview } = useQuery({
    queryKey: ['item-detail', previewItemName],
    queryFn: () => fetchItemDetail(previewItemName!),
    enabled: isOpen && Boolean(previewItemName),
  });

  const filteredItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return holdableItems.filter((item) => {
      if (
        selectedCategory !== 'all' &&
        getCompetitiveItemCategory(item.name) !== selectedCategory
      ) {
        return false;
      }
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.name.replace(/-/g, ' ').toLowerCase().includes(query)
      );
    });
  }, [holdableItems, searchTerm, selectedCategory]);

  if (!isOpen) return null;

  const displayedItems = filteredItems.slice(0, visibleLimit);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-[85vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gls-rainbow-line w-full shrink-0" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#28313C] shrink-0">
          <div className="flex items-center gap-2.5">
            <Backpack className="w-5 h-5 text-[#38C8E8]" />
            <div>
              <h3 className="text-base sm:text-lg font-display font-bold text-[#F0F2F5]">
                Selecionar Item Competitivo (item equipado)
              </h3>
              <p className="text-xs text-[#8793A1]">
                Clique em um item para ver a descrição e depois confirme a escolha. A disponibilidade depende do jogo e da regulação.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 bg-[#080A0E]/80 border-b border-[#28313C] space-y-2.5 shrink-0">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8793A1] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setVisibleLimit(48);
                }}
                placeholder="Pesquisar item competitivo (ex: leftovers, choice-scarf, focus-sash, booster-energy)..."
                className="w-full pl-9 pr-3 py-2 rounded-sm bg-[#11151B] border border-[#28313C] text-xs text-[#F0F2F5] placeholder:text-[#8793A1] focus:outline-none focus:border-[#38C8E8]"
              />
            </div>

            {currentItem && (
              <button
                type="button"
                onClick={() => {
                  onSelectItem(null);
                  onClose();
                }}
                className="px-3.5 py-2 rounded-sm bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800 text-xs font-medium text-rose-200"
              >
                Remover Item Atual
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_ORDER.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setVisibleLimit(48);
                  }}
                  className={`px-2.5 py-1 rounded-sm border text-[11px] font-mono font-semibold transition-colors ${
                    active
                      ? 'bg-[#38C8E8] border-[#38C8E8] text-[#080A0E]'
                      : 'bg-[#11151B] border-[#28313C] text-[#8793A1] hover:text-[#F0F2F5] hover:border-[#38C8E8]/50'
                  }`}
                >
                  {COMPETITIVE_ITEM_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[96px] px-5 py-3 bg-[#1A2029]/60 border-b border-[#28313C] flex items-center gap-3 shrink-0 overflow-hidden">
          {previewItemName ? (
            <>
              <ItemSprite
                name={previewItemName}
                spriteUrl={previewDetail?.spriteUrl}
                className="w-9 h-9 object-contain bg-[#080A0E] rounded-sm p-1 border border-[#28313C] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#38C8E8] capitalize">
                  {previewItemName.replace(/-/g, ' ')}
                </p>
                <p className="text-xs text-[#F0F2F5]/90 line-clamp-2">
                  {isLoadingPreview ? 'Carregando descrição do item...' : previewDetail?.description}
                </p>
                {isPreviewError && (
                  <p className="text-xs text-rose-300">
                    Não foi possível carregar a descrição.{' '}
                    <button type="button" className="underline" onClick={() => void refetchPreview()}>
                      Tentar novamente
                    </button>
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={!previewItemName || previewItemName === currentItem}
                onClick={() => {
                  onSelectItem(previewItemName);
                  onClose();
                }}
                className="shrink-0 rounded-sm bg-[#38C8E8] px-3 py-2 text-xs font-semibold text-[#080A0E] hover:bg-[#5bd4ef] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {previewItemName === currentItem ? 'Item equipado' : 'Confirmar item'}
              </button>
            </>
          ) : (
            <p className="text-xs text-[#8793A1]">
              Clique em um item para manter a descrição visível antes de confirmar.
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-[#8793A1]">
              Carregando catálogo de itens competitivos...
            </div>
          ) : isError ? (
            <AsyncStateNotice state="error" message="Não foi possível carregar os itens." onRetry={async () => { await refetch(); }} />
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#8793A1]">
              Nenhum item competitivo encontrado com esse filtro.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {displayedItems.map((item) => {
                  const isEquipped = currentItem === item.name;
                  const isPreviewed = previewItemName === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setPreviewItemName(item.name)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-sm border text-left transition-colors ${
                        isPreviewed
                          ? 'bg-[#1A2029] border-[#38C8E8] text-[#F0F2F5]'
                          : 'bg-[#080A0E] border-[#28313C] hover:border-[#38C8E8]/60 text-[#F0F2F5]'
                      }`}
                    >
                      <ItemSprite
                        name={item.name}
                        loading="lazy"
                        className="w-7 h-7 object-contain shrink-0"
                      />
                      <span className="min-w-0 flex-1 text-xs font-medium capitalize truncate">
                        {item.name.replace(/-/g, ' ')}
                      </span>
                      {isEquipped && (
                        <span className="shrink-0 text-[9px] font-mono font-semibold text-emerald-300">
                          Equipado
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {displayedItems.length < filteredItems.length && (
                <div className="flex justify-center pt-4">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 48)}
                    className="px-4 py-2 rounded-sm bg-[#1A2029] hover:border-[#38C8E8] border border-[#28313C] text-xs font-medium text-[#F0F2F5]"
                  >
                    Carregar mais itens ({filteredItems.length - displayedItems.length} restantes)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
