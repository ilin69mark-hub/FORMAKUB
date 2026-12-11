"use client";

import { useState } from "react";
import {
  BODY_MATERIALS,
  COUNTERTOPS,
  FACADE_MATERIALS,
  HANDLES,
  facadeThicknesses,
  findFacadeMaterial,
  snapCountertopThickness,
} from "@/content/catalog";
import {
  LED_COLOR_TEMPS,
  LED_CONTROLS,
  LED_DIFFUSERS,
  LED_POWERS,
  LED_PROFILES,
  LED_VOLTAGES,
  ledColorHex,
} from "@/content/lighting";
import { PLINTH_MATERIALS, findPlinthMaterial } from "@/content/plinth";
import {
  FLOOR_LAYOUTS,
  findFloorMaterial,
  normalizeFloor,
} from "@/lib/configurator/floor";
import { formatRub, kitchenUpperModules } from "@/lib/configurator/display";
import { withKitchenFacadeThickness } from "@/lib/configurator/defaults";
import {
  TILE_COLORS,
  TILE_PATTERNS,
  findTileColor,
  findTileFormat,
  normalizeTileSelection,
  type TileSelection,
} from "@/lib/configurator/tile";
import { isLegacyFacadeMaterial } from "@/lib/configurator/materials";
import {
  KITCHEN_MATERIAL_LEVELS,
  KITCHEN_MATERIAL_LEVEL_LABELS,
  hasCustomLevelFinishes,
  normalizeLevelFinishes,
  resolveLevelFinishes,
  withLevelFinish,
} from "@/lib/configurator/material-levels";
import type { KitchenMaterialLevel } from "@/lib/configurator/types";
import {
  bodyMaterialVariantKey,
  countertopMaterialVariantKey,
  facadeMaterialVariantKey,
  plinthMaterialVariantKey,
} from "@/lib/configurator/material-variant-keys";
import type {
  FurnitureConfig,
  KitchenConfig,
  WardrobeConfig,
} from "@/lib/configurator/types";
import {
  ChoiceCard,
  HelpHint,
  PanelSection,
  SwatchField,
  SwitchRow,
} from "./ui";

/** Компактный ряд вариантов (напряжение, мощность, температура цвета). */
function ChipGroup({
  title,
  help,
  items,
  value,
  onPick,
}: {
  title: string;
  /** Пояснение под знаком «?» — не занимает место в панели. */
  help?: string;
  items: { id: number | string; label: string; dot?: string }[];
  value: number | string;
  onPick: (id: number | string) => void;
}) {
  return (
    <div>
      <div className="flex items-center gap-1 text-[0.56rem] font-bold uppercase tracking-[0.12em] text-ink/40">
        {title}
        {help ? <HelpHint label={title}>{help}</HelpHint> : null}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {items.map((item) => {
          const active = item.id === value;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => onPick(item.id)}
              className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.55rem] font-semibold transition-colors ${
                active
                  ? "border-copper bg-copper/10 text-copper"
                  : "border-ink/10 bg-white/40 text-ink/55 hover:bg-white/70"
              }`}
            >
              {item.dot ? (
                <span
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-ink/10"
                  style={{ background: item.dot }}
                />
              ) : null}
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MaterialsPanel({
  config,
  onChange,
  tile,
  onTileChange,
  archivedMaterialKeys,
}: {
  config: FurnitureConfig;
  onChange: (next: FurnitureConfig) => void;
  /** Плитка фартука: визуальный слой, в конфигурацию не входит. */
  tile?: TileSelection;
  onTileChange?: (next: TileSelection) => void;
  /** P-ARCHIVE-1: ключи архивных декоров/толщин. */
  archivedMaterialKeys?: readonly string[];
}) {
  const archived = new Set(archivedMaterialKeys ?? []);
  const kitchenConfig = config.kind === "kitchen" ? config : null;
  const [levelsMode, setLevelsMode] = useState(
    Boolean(kitchenConfig && hasCustomLevelFinishes(kitchenConfig)),
  );
  const [activeLevel, setActiveLevel] =
    useState<KitchenMaterialLevel>("floor");
  const levelsEnabled = Boolean(
    kitchenConfig &&
      (levelsMode || hasCustomLevelFinishes(kitchenConfig)),
  );
  const body = BODY_MATERIALS[0];
  const facade =
    findFacadeMaterial(config.facadeMaterial) ?? FACADE_MATERIALS[0];
  const facadeThicknessOptions =
    config.kind === "kitchen" ? facadeThicknesses(config.facadeMaterial) : [];
  const bodyFinishOptions = body.finishes.filter(
    (item) =>
      item.id === config.bodyFinish ||
      !archived.has(bodyMaterialVariantKey(item.id)),
  );
  const bodyFinish = bodyFinishOptions.some((item) => item.id === config.bodyFinish)
    ? config.bodyFinish
    : bodyFinishOptions[0]?.id ?? body.finishes[0].id;
  const facadeFinishOptions = facade.finishes.filter(
    (item) =>
      item.id === config.facadeFinish ||
      !archived.has(
        facadeMaterialVariantKey(
          facade.id,
          config.facadeThickness,
          item.id,
        ),
      ),
  );

  /* Порядок действий: материал → покрытие → толщина → геометрия. */
  const pickFacadeMaterial = (material: (typeof FACADE_MATERIALS)[number]) => {
    /* Покрытие сохраняем, если декор есть и у нового материала — пользователь
     * не теряет уже сделанный выбор при смене материала. Архивные декоры в
     * новых выборах не предлагаются. */
    const available = material.finishes.filter(
      (item) =>
        !archived.has(
          facadeMaterialVariantKey(
            material.id,
            config.facadeThickness,
            item.id,
          ),
        ),
    );
    const finishId =
      available.find((item) => item.id === config.facadeFinish)?.id ??
      available[0]?.id ??
      material.finishes[0].id;
    if (config.kind === "wardrobe") {
      if (material.id !== "ldsp" && material.id !== "mdf_pvc") return;
      onChange({
        ...config,
        facadeMaterial: material.id,
        facadeThickness:
          material.id === "ldsp"
            ? 16
            : config.facadeThickness === 16
              ? 19
              : config.facadeThickness,
        facadeFinish: finishId,
      });
      return;
    }
    const next = {
      ...config,
      facadeMaterial: material.id,
      facadeFinish: finishId,
    };
    const withThickness = withKitchenFacadeThickness(
      next,
      next.facadeThickness,
    );
    // При смене материала фасада декоры уровней, которых нет в новой
    // палитре, возвращаются к общему цвету.
    onChange({
      ...withThickness,
      levelFinishes: normalizeLevelFinishes(withThickness),
    });
  };

  return (
    <>
      {kitchenConfig && (
        <PanelSection
          className="mb-4"
          title="Цвета по уровням"
          help="Общие цвета ниже — значения по умолчанию. Уровень можно переопределить: низ, верх, антресоль или пеналы/техника."
        >
          <SwitchRow
            title="Разные цвета по уровням"
            description="Низ, верх, антресоль и пеналы могут отличаться декором корпуса и фасадов"
            checked={levelsEnabled}
            onChange={(checked) => {
              setLevelsMode(checked);
              if (!checked) {
                onChange({ ...kitchenConfig, levelFinishes: undefined });
              }
            }}
          />
          {levelsEnabled && (
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-1 rounded-lg border border-ink/10 bg-white/30 p-1">
                {KITCHEN_MATERIAL_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={activeLevel === level}
                    onClick={() => setActiveLevel(level)}
                    className={`rounded-md px-2 py-1 text-[0.58rem] font-semibold transition-colors ${
                      activeLevel === level
                        ? "bg-ink text-cream"
                        : "text-ink/50 hover:bg-white/70 hover:text-ink"
                    }`}
                  >
                    {KITCHEN_MATERIAL_LEVEL_LABELS[level]}
                  </button>
                ))}
              </div>
              {(() => {
                const finishes = resolveLevelFinishes(
                  kitchenConfig,
                  activeLevel,
                );
                const override = kitchenConfig.levelFinishes?.[activeLevel];
                const levelBodyOptions = body.finishes.filter(
                  (item) =>
                    item.id === finishes.bodyFinish ||
                    !archived.has(bodyMaterialVariantKey(item.id)),
                );
                const levelFacadeOptions = facade.finishes.filter(
                  (item) =>
                    item.id === finishes.facadeFinish ||
                    !archived.has(
                      facadeMaterialVariantKey(
                        facade.id,
                        kitchenConfig.facadeThickness,
                        item.id,
                      ),
                    ),
                );
                return (
                  <div className="space-y-3">
                    <SwatchField
                      label="Цвет корпуса"
                      finishes={levelBodyOptions}
                      value={finishes.bodyFinish}
                      onChange={(id) =>
                        onChange(
                          withLevelFinish(kitchenConfig, activeLevel, {
                            bodyFinish: id,
                          }),
                        )
                      }
                    />
                    <SwatchField
                      label="Покрытие фасада"
                      finishes={levelFacadeOptions}
                      value={finishes.facadeFinish}
                      onChange={(id) =>
                        onChange(
                          withLevelFinish(kitchenConfig, activeLevel, {
                            facadeFinish: id,
                          }),
                        )
                      }
                    />
                    {override?.bodyFinish || override?.facadeFinish ? (
                      <button
                        type="button"
                        onClick={() =>
                          onChange(
                            withLevelFinish(kitchenConfig, activeLevel, {
                              bodyFinish: undefined,
                              facadeFinish: undefined,
                            }),
                          )
                        }
                        className="text-[0.58rem] font-semibold text-copper"
                      >
                        Вернуть общий цвет
                      </button>
                    ) : (
                      <p className="text-[0.58rem] leading-relaxed text-ink/40">
                        Уровень наследует общие цвета.
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          )}
        </PanelSection>
      )}
      {/* На широких мониторах — две колонки, как во вкладке «Состав»: панель
       * перестаёт прокручиваться. Корпус и фартук — слева, фасады — справа. */}
      <div className="space-y-4 min-[1700px]:grid min-[1700px]:grid-cols-2 min-[1700px]:items-start min-[1700px]:gap-5 min-[1700px]:space-y-0">
      {!levelsEnabled && (
        <PanelSection
          className="min-[1700px]:col-start-1 min-[1700px]:row-start-1"
          title="Корпус"
          help="Материал корпуса фиксирован: ЛДСП 16 мм. Доступен только выбор декора — он же задаёт цвет корпуса."
        >
          <SwatchField
            label="Цвет корпуса"
            finishes={bodyFinishOptions}
            value={bodyFinish}
            onChange={(id) => onChange({ ...config, bodyFinish: id })}
          />
        </PanelSection>
      )}

      <PanelSection
        className="min-[1700px]:col-start-2 min-[1700px]:row-span-2 min-[1700px]:row-start-1 min-[1700px]:border-t-0 min-[1700px]:pt-0"
        title="Фасады"
      >
        <div className="flex items-center gap-1 text-[0.56rem] font-bold uppercase tracking-[0.12em] text-ink/40">
          Материал
          <HelpHint label="Материал фасада">{facade.description}</HelpHint>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {FACADE_MATERIALS.filter(
            (material) =>
              !material.hidden &&
              (config.kind !== "wardrobe" ||
                material.id === "ldsp" ||
                material.id === "mdf_pvc"),
          ).map((material) => (
            <ChoiceCard
              key={material.id}
              title={material.shortName}
              description={
                material.ratePerSqm ? `${formatRub(material.ratePerSqm)}/м²` : undefined
              }
              selected={config.facadeMaterial === material.id}
              onClick={() => pickFacadeMaterial(material)}
            />
          ))}
        </div>
        {isLegacyFacadeMaterial(config.facadeMaterial) && (
          <p className="mt-2 text-[0.6rem] leading-relaxed text-copper">
            Исторический материал. Для нового сохранения выберите ЛДСП или МДФ.
          </p>
        )}
        {levelsEnabled ? (
          <p className="mt-3 text-[0.6rem] leading-relaxed text-ink/45">
            Цвета корпуса и фасадов задаются по уровням в секции «Цвета по
            уровням». Материал и толщина фасада остаются общими.
          </p>
        ) : (
          <div className="mt-3">
            <SwatchField
              label="Покрытие фасада"
              finishes={facadeFinishOptions}
              value={config.facadeFinish}
              onChange={(id) => onChange({ ...config, facadeFinish: id })}
            />
          </div>
        )}

        {config.kind === "kitchen" && (
          <div className="mt-3">
            {facadeThicknessOptions.length > 0 ? (
              <ChipGroup
                title="Толщина фасада, мм"
                items={facadeThicknessOptions.map((value) => ({
                  id: value,
                  label: String(value),
                }))}
                value={config.facadeThickness}
                onPick={(id) =>
                  onChange(
                    withKitchenFacadeThickness(config, Number(id)),
                  )
                }
              />
            ) : (
              <p className="text-[0.6rem] leading-relaxed text-copper">
                Для этого материала толщина фасада пока не утверждена; расчёт
                использует {config.facadeThickness} мм.
              </p>
            )}
          </div>
        )}

      </PanelSection>

      {config.kind === "kitchen" && tile && onTileChange ? (
        <PanelSection
          className={`min-[1700px]:col-start-1 ${
            levelsEnabled
              ? "min-[1700px]:row-start-1"
              : "min-[1700px]:row-start-2"
          }`}
          title="Фартук (плитка)"
          help="Только визуализация на схеме: плитка не входит в расчёт и не сохраняется в проекте."
        >
          {(() => {
            const activeFormat = findTileFormat(tile.formatId);
            const activeColor = findTileColor(tile.colorId);
            return (
              <>
                <SwatchField
                  label="Коллекция"
                  finishes={TILE_COLORS.map((color) => ({
                    id: color.id,
                    name: color.label,
                    hex: color.hex,
                    swatchUrl: color.swatchUrl,
                  }))}
                  value={tile.colorId}
                  onChange={(id) => {
                    const color = findTileColor(id);
                    onTileChange(
                      normalizeTileSelection({
                        ...tile,
                        colorId: id,
                        formatId: color.formatId ?? tile.formatId,
                        patternId: color.patternId ?? tile.patternId,
                      }),
                    );
                  }}
                />
                <p className="mt-2 text-[0.62rem] text-ink/50">
                  Формат {activeFormat.label} см — по размеру коллекции.
                  Материал: {activeColor.label}.
                </p>
                <div className="mt-3">
                  <ChipGroup
                    title="Укладка"
                    items={activeFormat.patterns.map((patternId) => ({
                      id: patternId,
                      label:
                        TILE_PATTERNS.find((pattern) => pattern.id === patternId)
                          ?.label ?? patternId,
                    }))}
                    value={tile.patternId}
                    onPick={(id) =>
                      onTileChange(
                        normalizeTileSelection({
                          ...tile,
                          patternId: id as TileSelection["patternId"],
                        }),
                      )
                    }
                  />
                </div>
              </>
            );
          })()}
        </PanelSection>
      ) : null}
      </div>
    </>
  );
}

export function FittingsPanel({
  config,
  onChange,
}: {
  config: FurnitureConfig;
  onChange: (next: FurnitureConfig) => void;
}) {
  return (
    /* На широких мониторах — две колонки, как во вкладке «Состав». */
    <div className="space-y-4 min-[1700px]:grid min-[1700px]:grid-cols-2 min-[1700px]:items-start min-[1700px]:gap-5 min-[1700px]:space-y-0">
      <div className="min-w-0 space-y-4">
        <PanelSection title="Ручки">
          <div className="grid grid-cols-2 gap-1.5">
            {HANDLES.filter((handle) => handle.id !== "none").map((handle) => (
              <ChoiceCard
                key={handle.id}
                title={handle.name}
                description={handle.rate > 0 ? `${formatRub(handle.rate)}/шт.` : "0 ₽"}
                selected={config.handle === handle.id}
                onClick={() =>
                  onChange({ ...config, handle: handle.id })
                }
              />
            ))}
          </div>
        </PanelSection>

        <PanelSection title="Петли" help="Доводчик снижает шум и продлевает ресурс петель.">
          <div className="grid grid-cols-2 gap-1.5">
            <ChoiceCard
              title="Стандартные"
              description="Базовая петля без доводчика."
              selected={config.hinge === "standard"}
              onClick={() => onChange({ ...config, hinge: "standard" })}
            />
            <ChoiceCard
              title="С доводчиком"
              description="Плавное закрывание фасада."
              selected={config.hinge === "soft"}
              onClick={() => onChange({ ...config, hinge: "soft" })}
            />
          </div>
        </PanelSection>
      </div>
    </div>
  );
}

export function KitchenOptionsPanel({
  config,
  onChange,
  archivedMaterialKeys,
}: {
  config: KitchenConfig;
  onChange: (next: KitchenConfig) => void;
  archivedMaterialKeys?: readonly string[];
}) {
  const archived = new Set(archivedMaterialKeys ?? []);
  const countertop =
    COUNTERTOPS.find((item) => item.id === config.countertop) ?? COUNTERTOPS[0];
  const countertopThickness = snapCountertopThickness(
    config.countertop,
    config.countertopThickness,
  );
  const countertopFinish =
    countertop.finishes.find(
      (finish) => finish.id === config.countertopFinish,
    ) ?? countertop.finishes[0];
  const countertopFinishOptions = countertop.finishes.filter(
    (finish) =>
      finish.id === config.countertopFinish ||
      !archived.has(
        countertopMaterialVariantKey(
          countertop.id,
          countertopThickness,
          finish.id,
        ),
      ),
  );

  const bodyOption = BODY_MATERIALS[0];
  const bodyFinish =
    bodyOption.finishes.find((finish) => finish.id === config.bodyFinish) ??
    bodyOption.finishes[0];
  const facadeOption =
    FACADE_MATERIALS.find((material) => material.id === config.facadeMaterial) ??
    FACADE_MATERIALS[0];
  const facadeFinish =
    facadeOption.finishes.find((finish) => finish.id === config.facadeFinish) ??
    facadeOption.finishes[0];

  const plinthOption =
    findPlinthMaterial(config.plinthMaterial) ?? PLINTH_MATERIALS[0];
  const floor = normalizeFloor(config.floor);
  const floorMaterial = findFloorMaterial(floor.material);
  // Единый расчёт опор для панели, 2D-схемы, спецификации и цены.
  // R1 (DOMAIN_CONFIRMED): подсветка доступна только при наличии верхних
  // модулей; без них переключатель заблокирован и показана подсказка.
  const upperModuleCount = kitchenUpperModules(config).length;
  const lightingAvailable = upperModuleCount > 0;
  const lightingOn = lightingAvailable && config.underCabinetLighting;

  return (
    /* На широких мониторах — две колонки, как во вкладке «Состав»: панель
     * перестаёт прокручиваться. Столешница и цоколь — слева, подсветка и
     * опоры — справа. */
    <div className="space-y-4 min-[1700px]:grid min-[1700px]:grid-cols-2 min-[1700px]:items-start min-[1700px]:gap-5 min-[1700px]:space-y-0">
      <div className="min-w-0 space-y-4">
        <PanelSection
          title="Столешница"
          help={`Считается по длине нижнего ряда. Мойка и варочная зона уже учтены в модулях. ${countertop.description} Декор: ${countertopFinish?.name}.`}
        >
          <div className="grid grid-cols-2 gap-1.5">
            {COUNTERTOPS.map((item) => (
              <ChoiceCard
                key={item.id}
                title={item.name}
                description={
                  item.ratePerLinearMeter
                    ? `${formatRub(item.ratePerLinearMeter)}/м`
                    : undefined
                }
                selected={config.countertop === item.id}
                onClick={() =>
                  onChange({
                    ...config,
                    countertop: item.id,
                    countertopFinish: item.finishes.find(
                      (finish) =>
                        !archived.has(
                          countertopMaterialVariantKey(
                            item.id,
                            item.defaultThickness,
                            finish.id,
                          ),
                        ),
                    )?.id,
                    countertopThickness: item.defaultThickness,
                  })
                }
              />
            ))}
          </div>
          <div className="mt-3">
            <ChipGroup
              title="Толщина столешницы, мм"
              items={countertop.thicknesses.map((value) => ({
                id: value,
                label: String(value),
              }))}
              value={snapCountertopThickness(
                config.countertop,
                config.countertopThickness,
              )}
              onPick={(id) =>
                onChange({
                  ...config,
                  countertopThickness: snapCountertopThickness(
                    config.countertop,
                    Number(id),
                  ),
                })
              }
            />
          </div>
          <div className="mt-3">
            <SwatchField
              label="Декор столешницы"
              finishes={countertopFinishOptions}
              value={
                config.countertopFinish ??
                countertop.finishes[0]?.id ??
                ""
              }
              onChange={(id) =>
                onChange({ ...config, countertopFinish: id })
              }
            />
          </div>
        </PanelSection>

        <section className="border-t border-ink/10 pt-4">
          <SwitchRow
            title="Цоколь"
            checked={config.plinth}
            onChange={(checked) => onChange({ ...config, plinth: checked })}
          />

          {config.plinth && (
            <div className="mt-3 space-y-3">
              <div>
                <div className="grid grid-cols-2 gap-1.5 min-[1700px]:grid-cols-3">
                  {PLINTH_MATERIALS.map((material) => (
                    <ChoiceCard
                      key={material.id}
                      title={material.name}
                      meta={
                        material.id === "ldsp"
                          ? "в цвет корпуса"
                          : material.id === "mdf"
                            ? "в цвет фасадов"
                            : `${material.ratePerMeter} ₽/м`
                      }
                      selected={config.plinthMaterial === material.id}
                      onClick={() =>
                        onChange({
                          ...config,
                          plinthMaterial: material.id,
                          plinthThickness: material.defaultThickness,
                          plinthFinish: material.finishes[0].id,
                        })
                      }
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <ChipGroup
                  title="Толщина, мм"
                  items={plinthOption.thicknesses.map((value) => ({
                    id: value,
                    label: String(value),
                  }))}
                  value={config.plinthThickness}
                  onPick={(id) =>
                    onChange({ ...config, plinthThickness: Number(id) })
                  }
                />
                {plinthOption.id === "plastic" ? (
                  <ChipGroup
                    title="Исполнение"
                    items={plinthOption.finishes
                      .filter(
                        (finish) =>
                          finish.id === config.plinthFinish ||
                          !archived.has(plinthMaterialVariantKey(finish.id)),
                      )
                      .map((finish) => ({
                        id: finish.id,
                        label: finish.name,
                      }))}
                    value={config.plinthFinish}
                    onPick={(id) =>
                      onChange({ ...config, plinthFinish: String(id) })
                    }
                  />
                ) : (
                  <div className="rounded-lg border border-ink/8 bg-white/35 px-3 py-2 text-[0.62rem] leading-relaxed text-ink/55">
                    {plinthOption.id === "ldsp" ? (
                      <>
                        Цвет: <strong>{bodyFinish.name}</strong> · кромка ПВХ 2 мм
                      </>
                    ) : (
                      <>
                        Цвет: <strong>{facadeFinish.name}</strong> · МДФ ПВХ 16 мм
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        <PanelSection
          title="Пол"
          help="Только оформление 3D: ламинат и укладка. В расчёт не входит."
        >
          <SwatchField
            label="Декор ламината"
            finishes={floorMaterial.finishes}
            value={floor.finish}
            onChange={(id) =>
              onChange({ ...config, floor: { ...floor, finish: id } })
            }
          />
          <div className="mt-3">
            <ChipGroup
              title="Укладка"
              items={FLOOR_LAYOUTS.map((item) => ({
                id: item.id,
                label: item.label,
              }))}
              value={floor.layout}
              onPick={(id) =>
                onChange({
                  ...config,
                  floor: { ...floor, layout: id as typeof floor.layout },
                })
              }
            />
          </div>
        </PanelSection>
      </div>

      <div className="min-w-0 space-y-4">
        <PanelSection title="Подсветка верхнего ряда">
          <SwitchRow
            title="Подсветка"
            description={
              !lightingAvailable
                ? "Чтобы включить подсветку, добавьте верхние модули."
                : lightingOn
                  ? undefined
                  : "Светодиодная лента под верхними шкафами."
            }
            checked={lightingOn}
            disabled={!lightingAvailable}
            onChange={(checked) => onChange({ ...config, underCabinetLighting: checked })}
          />
          {lightingOn && (
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2">
              <ChipGroup
                title="Напряжение"
                items={LED_VOLTAGES.map((value) => ({ id: value, label: `${value} В` }))}
                value={config.lighting.voltage}
                onPick={(id) =>
                  onChange({
                    ...config,
                    lighting: { ...config.lighting, voltage: id as 12 | 24 },
                  })
                }
              />
              <ChipGroup
                title="Мощность"
                items={LED_POWERS.map((value) => ({
                  id: value,
                  label: `${value} Вт/м`,
                }))}
                value={config.lighting.powerPerMeter}
                onPick={(id) =>
                  onChange({
                    ...config,
                    lighting: {
                      ...config.lighting,
                      powerPerMeter: id as 4.8 | 9.6 | 14.4 | 19.2,
                    },
                  })
                }
              />
              </div>
              <ChipGroup
                title="Цветовая температура"
                items={LED_COLOR_TEMPS.map((value) => ({
                  id: value,
                  label: `${value} K`,
                  dot: ledColorHex(value),
                }))}
                value={config.lighting.colorTemp}
                onPick={(id) =>
                  onChange({
                    ...config,
                    lighting: {
                      ...config.lighting,
                      colorTemp: id as 2700 | 3000 | 4000 | 5000 | 6000,
                    },
                  })
                }
              />

              <ChipGroup
                title="Профиль"
                help={LED_PROFILES.map(
                  (profile) => `${profile.name} — ${profile.description}`,
                ).join(" ")}
                items={LED_PROFILES.map((profile) => ({
                  id: profile.id,
                  label: profile.name,
                }))}
                value={config.lighting.profile}
                onPick={(id) =>
                  onChange({
                    ...config,
                    lighting: { ...config.lighting, profile: id as KitchenConfig["lighting"]["profile"] },
                  })
                }
              />

              <ChipGroup
                title="Рассеиватель"
                help={LED_DIFFUSERS.map(
                  (diffuser) => `${diffuser.name} — ${diffuser.description}`,
                ).join(" ")}
                items={LED_DIFFUSERS.map((diffuser) => ({
                  id: diffuser.id,
                  label: diffuser.name,
                }))}
                value={config.lighting.diffuser}
                onPick={(id) =>
                  onChange({
                    ...config,
                    lighting: { ...config.lighting, diffuser: id as KitchenConfig["lighting"]["diffuser"] },
                  })
                }
              />

              <ChipGroup
                title="Управление"
                items={LED_CONTROLS.map((control) => ({
                  id: control.id,
                  label: control.name,
                }))}
                value={config.lighting.control}
                onPick={(id) =>
                  onChange({
                    ...config,
                    lighting: { ...config.lighting, control: id as KitchenConfig["lighting"]["control"] },
                  })
                }
              />

            </div>
          )}
        </PanelSection>

      </div>
    </div>
  );
}

export function WardrobeOptionsPanel({
  config,
  onChange,
}: {
  config: WardrobeConfig;
  onChange: (next: WardrobeConfig) => void;
}) {
  return (
    <div className="space-y-4">
      <PanelSection title="Опции шкафа" hint="Дополнительные элементы, которые влияют на стоимость.">
        <div className="space-y-2">
          <SwitchRow
            title="Цоколь"
            description="Нижняя планка по всей ширине корпуса."
            checked={config.plinth}
            onChange={(checked) => onChange({ ...config, plinth: checked })}
          />
          <SwitchRow
            title="LED-подсветка"
            description={`Подсветка секций: ${config.sections.length} шт.`}
            checked={config.ledLighting}
            onChange={(checked) => onChange({ ...config, ledLighting: checked })}
          />
        </div>
      </PanelSection>

      <PanelSection title="Как считается шкаф">
        <ul className="space-y-2 text-[0.64rem] leading-relaxed text-ink/48">
          <li className="flex gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-copper" />
            Корпус — по площади и глубине выбранного материала.
          </li>
          <li className="flex gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-copper" />
            Фасады — по площади с учётом геометрии и покрытия.
          </li>
          <li className="flex gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-copper" />
            Наполнение — полки, штанги, ящики и подсветка по количеству.
          </li>
        </ul>
        <p className="mt-3 rounded-lg border border-ink/8 bg-white/35 px-3 py-2 text-[0.6rem] leading-relaxed text-ink/42">
          Наполнение настраивается во вкладке «Секции». Здесь — только общие
          опции корпуса.
        </p>
      </PanelSection>
    </div>
  );
}
