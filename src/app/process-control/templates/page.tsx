"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronUp, X } from "lucide-react";
import Modal from "@/components/Modal";
import styles from "./Templates.module.css";

interface StepRequiredMaterial {
    rawMaterialId: number;
    qtyPerUnitOutput: number;
    unitId: number;
    rawMaterial?: { name: string; code?: string };
    unit?: { name: string };
}

interface TemplateStep {
    id: number;
    position: number;
    name: string;
    idealDurationMin: number | null;
    requiresInput: boolean;
    instructions: string | null;
    stepRequiredMaterials?: StepRequiredMaterial[];
}

interface MaterialRow {
    rawMaterialId: string;
    quantity: number;
    unitId: number;
}

interface Template {
    id: number;
    productVariantId: number;
    version: number;
    name: string;
    isActive: boolean;
    notes: string | null;
    templateSteps: TemplateStep[];
    productVariant?: { name: string; product?: { name: string } };
}

interface Variant {
    id: number;
    name: string;
    product: { name: string };
}

const TemplatesPage = () => {
    const router = useRouter();
    const [templates, setTemplates] = useState<Template[]>([]);
    const [variants, setVariants] = useState<Variant[]>([]);
    const [expandedId, setExpandedId] = useState<number | null>(null);
    const [editingStepId, setEditingStepId] = useState<number | null>(null);
    const [showNewTemplate, setShowNewTemplate] = useState(false);
    const [showNewStep, setShowNewStep] = useState<number | null>(null);

    // Inline error & confirmation states
    const [newTemplateError, setNewTemplateError] = useState<string | null>(null);
    const [stepError, setStepError] = useState<string | null>(null);
    const [stepToDelete, setStepToDelete] = useState<number | null>(null);
    const [deletingStep, setDeletingStep] = useState(false);

    // New template form
    const [newTplVariantId, setNewTplVariantId] = useState("");
    const [newTplName, setNewTplName] = useState("");

    // Inline product + variant creation
    const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
    const [showCreateProduct, setShowCreateProduct] = useState(false);
    const [newCategoryId, setNewCategoryId] = useState("");
    const [newProductName, setNewProductName] = useState("");
    const [newProductSku, setNewProductSku] = useState("");
    const [newVariantName, setNewVariantName] = useState("");
    const [skuHint, setSkuHint] = useState<string | null>(null);
    const [creatingProduct, setCreatingProduct] = useState(false);
    const [createProductError, setCreateProductError] = useState<string | null>(null);
    const [showCreateCategory, setShowCreateCategory] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState("");
    const [creatingCategory, setCreatingCategory] = useState(false);

    // Raw materials + units for step material assignment
    const [rawMaterials, setRawMaterials] = useState<Array<{ id: number; name: string; code: string; defaultUnitId: number | null }>>([]);
    const [units, setUnits] = useState<Array<{ id: number; name: string }>>([]);

    // New step form
    const [newStepName, setNewStepName] = useState("");
    const [newStepDuration, setNewStepDuration] = useState("");
    const [newStepInstructions, setNewStepInstructions] = useState("");
    const [newStepRequiresInput, setNewStepRequiresInput] = useState(false);
    const [newStepMaterials, setNewStepMaterials] = useState<MaterialRow[]>([]);

    // Edit step form
    const [editStepName, setEditStepName] = useState("");
    const [editStepDuration, setEditStepDuration] = useState("");
    const [editStepInstructions, setEditStepInstructions] = useState("");
    const [editStepRequiresInput, setEditStepRequiresInput] = useState(false);
    const [editStepMaterials, setEditStepMaterials] = useState<MaterialRow[]>([]);

    const defaultUnitId = () => units[0]?.id ?? 1;

    const loadTemplates = useCallback(async () => {
        const res = await fetch("/api/process-templates", { credentials: "include" });
        if (!res.ok) return;
        const data: Array<Omit<Template, "templateSteps">> = await res.json();

        // Load detail for each template to get steps
        const detailed: Template[] = await Promise.all(
            data.map(async (tpl) => {
                const detailRes = await fetch(`/api/process-templates/${tpl.id}`, { credentials: "include" });
                if (detailRes.ok) {
                    return await detailRes.json();
                }
                return { ...tpl, templateSteps: [] };
            })
        );

        setTemplates(detailed);
    }, []);

    const loadVariants = useCallback(async () => {
        const res = await fetch("/api/product-variants", { credentials: "include" });
        if (res.ok) {
            const data = await res.json();
            setVariants(data);
        }
    }, []);

    const loadCategories = useCallback(async () => {
        const res = await fetch("/api/product-categories", { credentials: "include" });
        if (res.ok) {
            setCategories(await res.json());
        }
    }, []);

    const loadRefData = useCallback(async () => {
        const [matsRes, unitsRes] = await Promise.all([
            fetch("/api/raw-materials", { credentials: "include" }),
            fetch("/api/units", { credentials: "include" }),
        ]);
        if (matsRes.ok) setRawMaterials(await matsRes.json());
        if (unitsRes.ok) setUnits(await unitsRes.json());
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        loadTemplates();
        loadVariants();
        loadCategories();
        loadRefData();
    }, [loadTemplates, loadVariants, loadCategories, loadRefData]);

    // Helpers to edit a material-row list (used by both add and edit step forms).
    const addMaterialRow = (setter: React.Dispatch<React.SetStateAction<MaterialRow[]>>) =>
        setter((prev) => [...prev, { rawMaterialId: "", quantity: 1, unitId: defaultUnitId() }]);

    const removeMaterialRow = (setter: React.Dispatch<React.SetStateAction<MaterialRow[]>>, index: number) =>
        setter((prev) => prev.filter((_, i) => i !== index));

    const updateMaterialRow = (
        setter: React.Dispatch<React.SetStateAction<MaterialRow[]>>,
        index: number,
        field: keyof MaterialRow,
        value: string | number
    ) =>
        setter((prev) =>
            prev.map((row, i) => {
                if (i !== index) return row;
                const updated = { ...row, [field]: value } as MaterialRow;
                if (field === "rawMaterialId") {
                    const selected = rawMaterials.find((rm) => String(rm.id) === String(value));
                    if (selected?.defaultUnitId) updated.unitId = selected.defaultUnitId;
                }
                return updated;
            })
        );

    const materialsPayload = (rows: MaterialRow[]) =>
        rows
            .filter((row) => row.rawMaterialId && row.quantity > 0)
            .map((row) => ({
                rawMaterialId: parseInt(row.rawMaterialId, 10),
                qtyPerUnitOutput: row.quantity,
                unitId: row.unitId,
            }));

    const handleCreateCategory = async () => {
        setCreateProductError(null);
        if (!newCategoryName.trim()) {
            setCreateProductError("El nombre de la categoría es obligatorio.");
            return;
        }
        try {
            setCreatingCategory(true);
            const res = await fetch("/api/product-categories", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: newCategoryName.trim(), isActive: true }),
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || "No se pudo crear la categoría.");
            }
            const category = await res.json();
            setCategories((prev) => [...prev, category]);
            setNewCategoryId(String(category.id));
            setNewProductSku("");
            setSkuHint(null);
            setShowCreateCategory(false);
            setNewCategoryName("");
        } catch (err) {
            setCreateProductError(err instanceof Error ? err.message : "No se pudo crear la categoría.");
        } finally {
            setCreatingCategory(false);
        }
    };

    const handleGenerateSku = async () => {
        setCreateProductError(null);
        if (!newCategoryId) {
            setCreateProductError("Selecciona primero una categoría para generar el SKU.");
            return;
        }
        try {
            const res = await fetch(`/api/products/next-sku?category_id=${newCategoryId}`, {
                credentials: "include",
                cache: "no-store",
            });
            if (!res.ok) throw new Error("No se pudo generar el SKU.");
            const data = await res.json();
            setNewProductSku(data.sku);
            setSkuHint(data.convention);
        } catch (err) {
            setCreateProductError(err instanceof Error ? err.message : "No se pudo generar el SKU.");
        }
    };

    const handleCreateProductAndVariant = async () => {
        setCreateProductError(null);
        if (!newCategoryId) return setCreateProductError("La categoría es obligatoria.");
        if (!newProductName.trim()) return setCreateProductError("El nombre del producto es obligatorio.");
        if (!newProductSku.trim()) return setCreateProductError("El SKU es obligatorio.");
        if (!newVariantName.trim()) return setCreateProductError("El nombre de la variante es obligatorio.");

        try {
            setCreatingProduct(true);
            const productRes = await fetch("/api/products", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    categoryId: parseInt(newCategoryId, 10),
                    sku: newProductSku.trim(),
                    name: newProductName.trim(),
                    isActive: true,
                }),
            });
            if (!productRes.ok) {
                const err = await productRes.json().catch(() => ({}));
                throw new Error(err.error || "No se pudo crear el producto.");
            }
            const product = await productRes.json();

            const variantRes = await fetch("/api/product-variants", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId: product.id, name: newVariantName.trim(), isActive: true }),
            });
            if (!variantRes.ok) {
                const err = await variantRes.json().catch(() => ({}));
                throw new Error(err.error || "No se pudo crear la variante.");
            }
            const variant = await variantRes.json();

            await loadVariants();
            setNewTplVariantId(String(variant.id));

            setShowCreateProduct(false);
            setNewCategoryId("");
            setNewProductName("");
            setNewProductSku("");
            setNewVariantName("");
            setSkuHint(null);
        } catch (err) {
            setCreateProductError(err instanceof Error ? err.message : "No se pudo crear el producto.");
        } finally {
            setCreatingProduct(false);
        }
    };

    const handleCreateTemplate = async () => {
        setNewTemplateError(null);
        if (!newTplVariantId) {
            setNewTemplateError("Selecciona una variante de producto.");
            return;
        }
        if (!newTplName.trim()) {
            setNewTemplateError("El nombre de la plantilla es obligatorio.");
            return;
        }

        try {
            const res = await fetch("/api/process-templates", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    productVariantId: parseInt(newTplVariantId, 10),
                    name: newTplName.trim(),
                    isActive: true,
                }),
            });
            if (res.ok) {
                setShowNewTemplate(false);
                setNewTplName("");
                setNewTplVariantId("");
                loadTemplates();
            } else {
                const err = await res.json().catch(() => ({}));
                setNewTemplateError(err.error || "Error al crear plantilla.");
            }
        } catch {
            setNewTemplateError("Error de conexión al crear la plantilla.");
        }
    };

    const handleToggleActive = async (tpl: Template) => {
        setStepError(null);
        try {
            const res = await fetch(`/api/process-templates/${tpl.id}`, {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    productVariantId: tpl.productVariantId,
                    name: tpl.name,
                    isActive: !tpl.isActive,
                }),
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                setStepError(err.error || "No se pudo cambiar el estado de la plantilla.");
                return;
            }
            loadTemplates();
        } catch {
            setStepError("Error de conexión al actualizar el estado de la plantilla.");
        }
    };

    const handleAddStep = async (templateId: number) => {
        setStepError(null);
        if (!newStepName.trim()) {
            setStepError("El nombre del paso es obligatorio.");
            return;
        }

        const tpl = templates.find((t) => t.id === templateId);
        if (!tpl) return;

        try {
            const res = await fetch(`/api/templates/${templateId}/steps`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    processTemplateId: templateId,
                    name: newStepName.trim(),
                    idealDurationMin: newStepDuration ? parseInt(newStepDuration, 10) : null,
                    instructions: newStepInstructions.trim() || null,
                    requiresInput: newStepRequiresInput,
                    materials: materialsPayload(newStepMaterials),
                }),
            });
            if (res.ok) {
                setShowNewStep(null);
                setNewStepName("");
                setNewStepDuration("");
                setNewStepInstructions("");
                setNewStepRequiresInput(false);
                setNewStepMaterials([]);
                loadTemplates();
            } else {
                const err = await res.json().catch(() => ({}));
                setStepError(err.error || "Error al agregar paso.");
            }
        } catch {
            setStepError("Error de conexión al agregar el paso.");
        }
    };

    const handleStartEditStep = (step: TemplateStep) => {
        setStepError(null);
        setEditingStepId(step.id);
        setEditStepName(step.name);
        setEditStepDuration(step.idealDurationMin?.toString() || "");
        setEditStepInstructions(step.instructions || "");
        setEditStepRequiresInput(step.requiresInput);
        setEditStepMaterials(
            (step.stepRequiredMaterials || []).map((m) => ({
                rawMaterialId: String(m.rawMaterialId),
                quantity: Number(m.qtyPerUnitOutput),
                unitId: m.unitId,
            }))
        );
    };

    const handleSaveStep = async (templateId: number, step: TemplateStep) => {
        setStepError(null);
        if (!editStepName.trim()) {
            setStepError("El nombre del paso es obligatorio.");
            return;
        }

        try {
            const res = await fetch(`/api/template-steps/${step.id}`, {
                method: "PUT",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    processTemplateId: templateId,
                    name: editStepName.trim(),
                    position: step.position,
                    idealDurationMin: editStepDuration ? parseInt(editStepDuration, 10) : null,
                    instructions: editStepInstructions.trim() || null,
                    requiresInput: editStepRequiresInput,
                    materials: materialsPayload(editStepMaterials),
                }),
            });
            if (res.ok) {
                setEditingStepId(null);
                setEditStepMaterials([]);
                loadTemplates();
            } else {
                const err = await res.json().catch(() => ({}));
                setStepError(err.error || "Error al guardar los cambios del paso.");
            }
        } catch {
            setStepError("Error de conexión al guardar los cambios del paso.");
        }
    };

    const confirmDeleteStep = async () => {
        if (stepToDelete === null) return;
        setStepError(null);
        setDeletingStep(true);
        try {
            const res = await fetch(`/api/template-steps/${stepToDelete}`, {
                method: "DELETE",
                credentials: "include",
            });
            if (res.status === 403) {
                setStepError("Solo un administrador puede eliminar pasos.");
            } else if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                setStepError(err.error || "Error al eliminar el paso.");
            } else {
                await loadTemplates();
            }
        } catch {
            setStepError("Error de conexión al eliminar el paso.");
        } finally {
            setStepToDelete(null);
            setDeletingStep(false);
        }
    };

    const getVariantLabel = (tpl: Template) => {
        const v = variants.find((v) => v.id === tpl.productVariantId);
        if (v) return `${v.product?.name || ""} — ${v.name}`;
        return `Variante #${tpl.productVariantId}`;
    };

    const renderMaterialsEditor = (
        rows: MaterialRow[],
        setter: React.Dispatch<React.SetStateAction<MaterialRow[]>>
    ) => (
        <div className={styles.subField}>
            <div className={styles.materialsHead}>
                <span className={styles.label}>Materias primas del paso</span>
                <button type="button" className={styles.inlineButton} onClick={() => addMaterialRow(setter)}>
                    + Agregar materia prima
                </button>
            </div>

            {rows.length === 0 && (
                <p className={styles.empty}>Sin materias primas asignadas.</p>
            )}

            {rows.map((row, index) => (
                <div key={index} className={styles.materialRow}>
                    <div className={styles.materialFields}>
                        <select
                            value={row.rawMaterialId}
                            onChange={(e) => updateMaterialRow(setter, index, "rawMaterialId", e.target.value)}
                            className={styles.select}
                            aria-label="Materia prima"
                        >
                            <option value="">Materia prima...</option>
                            {rawMaterials.map((rm) => (
                                <option key={rm.id} value={rm.id}>{rm.code} — {rm.name}</option>
                            ))}
                        </select>
                        <div className={styles.pair}>
                            <input
                                type="number"
                                min="0.001"
                                step="0.001"
                                value={row.quantity}
                                onChange={(e) => updateMaterialRow(setter, index, "quantity", Math.max(0.001, parseFloat(e.target.value) || 0.001))}
                                className={styles.input}
                                aria-label="Cantidad"
                            />
                            <select
                                value={row.unitId}
                                onChange={(e) => updateMaterialRow(setter, index, "unitId", parseInt(e.target.value, 10))}
                                className={styles.select}
                                aria-label="Unidad"
                            >
                                {units.map((u) => (
                                    <option key={u.id} value={u.id}>{u.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <button
                        type="button"
                        className={styles.removeButton}
                        onClick={() => removeMaterialRow(setter, index)}
                        aria-label="Eliminar materia prima"
                        title="Eliminar materia prima"
                    >
                        <X size={16} />
                    </button>
                </div>
            ))}
        </div>
    );

    return (
        <div className="page">
            <Modal
                open={stepToDelete !== null}
                title="Eliminar paso"
                message="¿Seguro que deseas eliminar este paso de la plantilla? Esta acción no se puede deshacer."
                confirmText={deletingStep ? "Eliminando..." : "Eliminar"}
                cancelText="Cancelar"
                danger
                onCancel={() => {
                    if (!deletingStep) setStepToDelete(null);
                }}
                onConfirm={confirmDeleteStep}
            />

            <div className={styles.wrapper}>
                <button
                    type="button"
                    className={styles.back}
                    onClick={() => router.push("/process-control")}
                >
                    <ChevronLeft size={18} />
                    Control de procesos
                </button>

                <div className={styles.titleRow}>
                    <h1 className={styles.title}>Plantillas de proceso</h1>
                    <button
                        type="button"
                        className={styles.inlineButton}
                        onClick={() => {
                            setNewTemplateError(null);
                            setShowNewTemplate(!showNewTemplate);
                        }}
                    >
                        + Nueva plantilla
                    </button>
                </div>

                {showNewTemplate && (
                    <>
                        <p className={styles.sectionLabel}>Nueva plantilla</p>

                        <section className={styles.card}>
                            <div className={styles.field}>
                                <label className={styles.label} htmlFor="plantilla-variante">
                                    Variante de producto
                                </label>
                                <select
                                    id="plantilla-variante"
                                    value={newTplVariantId}
                                    onChange={(e) => {
                                        setNewTplVariantId(e.target.value);
                                        if (newTemplateError) setNewTemplateError(null);
                                    }}
                                    className={styles.select}
                                >
                                    <option value="">Seleccionar...</option>
                                    {variants.map((v) => (
                                        <option key={v.id} value={v.id}>
                                            {v.product?.name} — {v.name}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    className={styles.linkButton}
                                    onClick={() => setShowCreateProduct((prev) => !prev)}
                                >
                                    {showCreateProduct ? "Cancelar producto nuevo" : "+ Crear producto nuevo"}
                                </button>

                                {showCreateProduct && (
                                    <div className={styles.subPanel}>
                                        <p className={styles.subTitle}>Producto nuevo</p>

                                        <div className={styles.subField}>
                                            <label className={styles.label} htmlFor="nueva-categoria">
                                                Categoría
                                            </label>
                                            <select
                                                id="nueva-categoria"
                                                value={newCategoryId}
                                                onChange={(e) => {
                                                    setNewCategoryId(e.target.value);
                                                    setNewProductSku("");
                                                    setSkuHint(null);
                                                }}
                                                className={styles.select}
                                            >
                                                <option value="">Seleccionar...</option>
                                                {categories.map((c) => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                            </select>
                                            {showCreateCategory ? (
                                                <div className={styles.codeRow}>
                                                    <input
                                                        value={newCategoryName}
                                                        onChange={(e) => setNewCategoryName(e.target.value)}
                                                        placeholder="Nueva categoría"
                                                        aria-label="Nombre de la nueva categoría"
                                                        className={styles.input}
                                                    />
                                                    <button
                                                        type="button"
                                                        className={styles.inlineButton}
                                                        onClick={handleCreateCategory}
                                                    >
                                                        {creatingCategory ? "Creando..." : "Crear"}
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className={styles.linkButton}
                                                    onClick={() => setShowCreateCategory(true)}
                                                >
                                                    + Crear categoría
                                                </button>
                                            )}
                                        </div>

                                        <div className={styles.subField}>
                                            <label className={styles.label} htmlFor="nuevo-producto">
                                                Nombre del producto
                                            </label>
                                            <input
                                                id="nuevo-producto"
                                                value={newProductName}
                                                onChange={(e) => setNewProductName(e.target.value)}
                                                placeholder="Ej: Galletas de avena"
                                                className={styles.input}
                                            />
                                        </div>

                                        <div className={styles.subField}>
                                            <label className={styles.label} htmlFor="nuevo-sku">
                                                SKU
                                            </label>
                                            <div className={styles.codeRow}>
                                                <input
                                                    id="nuevo-sku"
                                                    value={newProductSku}
                                                    readOnly
                                                    aria-readonly="true"
                                                    placeholder="Ej: GAL001"
                                                    className={styles.input}
                                                />
                                                <button
                                                    type="button"
                                                    className={styles.inlineButton}
                                                    onClick={handleGenerateSku}
                                                    disabled={Boolean(newProductSku)}
                                                >
                                                    Generar
                                                </button>
                                            </div>
                                            {skuHint ? <p className={styles.hint}>{skuHint}</p> : null}
                                        </div>

                                        <div className={styles.subField}>
                                            <label className={styles.label} htmlFor="nueva-variante">
                                                Nombre de la variante
                                            </label>
                                            <input
                                                id="nueva-variante"
                                                value={newVariantName}
                                                onChange={(e) => setNewVariantName(e.target.value)}
                                                placeholder="Ej: Bolsa de 500 g"
                                                className={styles.input}
                                            />
                                        </div>

                                        {createProductError ? (
                                            <p className={styles.error}>{createProductError}</p>
                                        ) : null}

                                        <button
                                            type="button"
                                            className={styles.primaryButton}
                                            onClick={handleCreateProductAndVariant}
                                        >
                                            {creatingProduct ? "Creando..." : "Crear y seleccionar"}
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label} htmlFor="plantilla-nombre">
                                    Nombre
                                </label>
                                <input
                                    id="plantilla-nombre"
                                    value={newTplName}
                                    onChange={(e) => {
                                        setNewTplName(e.target.value);
                                        if (newTemplateError) setNewTemplateError(null);
                                    }}
                                    placeholder="Ej: Proceso estándar v1"
                                    className={styles.input}
                                />
                            </div>

                            {newTemplateError && (
                                <div className={styles.field}>
                                    <p className={styles.error} role="alert">{newTemplateError}</p>
                                </div>
                            )}

                            <div className={`${styles.field} ${styles.formActions}`}>
                                <button
                                    type="button"
                                    className={styles.inlineButton}
                                    onClick={() => {
                                        setNewTemplateError(null);
                                        setShowNewTemplate(false);
                                    }}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    className={styles.primaryButton}
                                    onClick={handleCreateTemplate}
                                >
                                    Crear
                                </button>
                            </div>
                        </section>
                    </>
                )}

                {templates.length === 0 && !showNewTemplate && (
                    <p className={styles.empty}>No hay plantillas configuradas. Crea una para empezar.</p>
                )}

                {templates.length > 0 && (
                    <p className={styles.sectionLabel}>Plantillas registradas</p>
                )}

                {templates.map((tpl) => (
                    <section key={tpl.id} className={`${styles.card} ${!tpl.isActive ? styles.inactive : ""}`}>
                        <button
                            type="button"
                            className={styles.templateHead}
                            onClick={() => {
                                setStepError(null);
                                setExpandedId(expandedId === tpl.id ? null : tpl.id);
                            }}
                            aria-expanded={expandedId === tpl.id}
                        >
                            <span className={styles.templateInfo}>
                                <span className={styles.templateName}>{tpl.name}</span>
                                <span className={styles.variantLabel}>{getVariantLabel(tpl)}</span>
                            </span>
                            <span className={styles.templateMeta}>
                                <span className={`${styles.badge} ${tpl.isActive ? styles.activeBadge : styles.inactiveBadge}`}>
                                    {tpl.isActive ? "Activa" : "Inactiva"}
                                </span>
                                <span className={styles.stepCount}>{tpl.templateSteps?.length || 0} pasos</span>
                                {expandedId === tpl.id ? (
                                    <ChevronUp size={18} className={styles.chevron} />
                                ) : (
                                    <ChevronDown size={18} className={styles.chevron} />
                                )}
                            </span>
                        </button>

                        {expandedId === tpl.id && (
                            <div className={styles.templateBody}>
                                <div className={styles.materialsHead}>
                                    <span className={styles.label}>Pasos</span>
                                    <button type="button" className={styles.linkButton} onClick={() => handleToggleActive(tpl)}>
                                        {tpl.isActive ? "Desactivar" : "Activar"}
                                    </button>
                                </div>

                                {stepError && (
                                    <p className={styles.error} role="alert">{stepError}</p>
                                )}

                                {tpl.templateSteps?.length === 0 && (
                                    <p className={styles.empty}>Sin pasos definidos.</p>
                                )}

                                <ol className={styles.stepList}>
                                    {(tpl.templateSteps || [])
                                        .sort((a, b) => a.position - b.position)
                                        .map((step, index) => (
                                            <li key={step.id} className={styles.stepItem}>
                                                {editingStepId === step.id ? (
                                                    <div className={styles.stepForm}>
                                                        <p className={styles.subTitle}>Editar paso</p>
                                                        <div className={styles.subField}>
                                                            <label className={styles.label} htmlFor={`editar-${step.id}-nombre`}>
                                                                Nombre del paso
                                                            </label>
                                                            <input
                                                                id={`editar-${step.id}-nombre`}
                                                                value={editStepName}
                                                                onChange={(e) => {
                                                                    setEditStepName(e.target.value);
                                                                    if (stepError) setStepError(null);
                                                                }}
                                                                className={styles.input}
                                                                placeholder="Nombre del paso"
                                                            />
                                                        </div>
                                                        <div className={styles.subField}>
                                                            <label className={styles.label} htmlFor={`editar-${step.id}-duracion`}>
                                                                Duración (min)
                                                            </label>
                                                            <input
                                                                id={`editar-${step.id}-duracion`}
                                                                value={editStepDuration}
                                                                onChange={(e) => setEditStepDuration(e.target.value)}
                                                                type="number"
                                                                className={styles.input}
                                                                placeholder="Duración (min)"
                                                            />
                                                        </div>
                                                        <div className={styles.subField}>
                                                            <label className={styles.label} htmlFor={`editar-${step.id}-instrucciones`}>
                                                                Instrucciones
                                                            </label>
                                                            <input
                                                                id={`editar-${step.id}-instrucciones`}
                                                                value={editStepInstructions}
                                                                onChange={(e) => setEditStepInstructions(e.target.value)}
                                                                className={styles.input}
                                                                placeholder="Instrucciones"
                                                            />
                                                        </div>
                                                        <label className={styles.checkbox}>
                                                            <input type="checkbox" checked={editStepRequiresInput} onChange={(e) => setEditStepRequiresInput(e.target.checked)} />
                                                            Requiere cantidad
                                                        </label>
                                                        {renderMaterialsEditor(editStepMaterials, setEditStepMaterials)}
                                                        <div className={styles.formActions}>
                                                            <button
                                                                type="button"
                                                                className={styles.inlineButton}
                                                                onClick={() => {
                                                                    setStepError(null);
                                                                    setEditingStepId(null);
                                                                }}
                                                            >
                                                                Cancelar
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className={styles.primaryButton}
                                                                onClick={() => handleSaveStep(tpl.id, step)}
                                                            >
                                                                Guardar
                                                            </button>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className={styles.stepRow}>
                                                        <span className={styles.stepNumber}>{index + 1}</span>
                                                        <div className={styles.stepInfo}>
                                                            <strong className={styles.stepName}>{step.name}</strong>
                                                            {step.idealDurationMin && <span className={styles.stepDuration}>{step.idealDurationMin} min</span>}
                                                            {step.instructions && <span className={styles.stepInstr}>{step.instructions}</span>}
                                                            {step.stepRequiredMaterials && step.stepRequiredMaterials.length > 0 && (
                                                                <span className={styles.stepInstr}>
                                                                    Materias: {step.stepRequiredMaterials.map((m) => `${m.rawMaterial?.name ?? `#${m.rawMaterialId}`} (${m.qtyPerUnitOutput} ${m.unit?.name ?? ""})`).join(", ")}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className={styles.stepActions}>
                                                            <button type="button" className={styles.linkButton} onClick={() => handleStartEditStep(step)}>Editar</button>
                                                            <button
                                                                type="button"
                                                                className={styles.dangerLink}
                                                                onClick={() => {
                                                                    setStepError(null);
                                                                    setStepToDelete(step.id);
                                                                }}
                                                            >
                                                                Eliminar
                                                            </button>
                                                        </div>
                                                    </div>
                                                )}
                                            </li>
                                        ))}
                                </ol>

                                {showNewStep === tpl.id ? (
                                    <div className={styles.stepForm}>
                                        <p className={styles.subTitle}>Agregar paso</p>
                                        <div className={styles.subField}>
                                            <label className={styles.label} htmlFor={`nuevo-${tpl.id}-nombre`}>
                                                Nombre del paso
                                            </label>
                                            <input
                                                id={`nuevo-${tpl.id}-nombre`}
                                                value={newStepName}
                                                onChange={(e) => {
                                                    setNewStepName(e.target.value);
                                                    if (stepError) setStepError(null);
                                                }}
                                                className={styles.input}
                                                placeholder="Nombre del paso"
                                            />
                                        </div>
                                        <div className={styles.subField}>
                                            <label className={styles.label} htmlFor={`nuevo-${tpl.id}-duracion`}>
                                                Duración ideal (min)
                                            </label>
                                            <input
                                                id={`nuevo-${tpl.id}-duracion`}
                                                value={newStepDuration}
                                                onChange={(e) => setNewStepDuration(e.target.value)}
                                                type="number"
                                                className={styles.input}
                                                placeholder="Duración ideal (min)"
                                            />
                                        </div>
                                        <div className={styles.subField}>
                                            <label className={styles.label} htmlFor={`nuevo-${tpl.id}-instrucciones`}>
                                                Instrucciones <span className={styles.optional}>· opcional</span>
                                            </label>
                                            <input
                                                id={`nuevo-${tpl.id}-instrucciones`}
                                                value={newStepInstructions}
                                                onChange={(e) => setNewStepInstructions(e.target.value)}
                                                className={styles.input}
                                                placeholder="Instrucciones (opcional)"
                                            />
                                        </div>
                                        <label className={styles.checkbox}>
                                            <input type="checkbox" checked={newStepRequiresInput} onChange={(e) => setNewStepRequiresInput(e.target.checked)} />
                                            Requiere ingresar cantidad
                                        </label>
                                        {renderMaterialsEditor(newStepMaterials, setNewStepMaterials)}
                                        <div className={styles.formActions}>
                                            <button
                                                type="button"
                                                className={styles.inlineButton}
                                                onClick={() => {
                                                    setStepError(null);
                                                    setShowNewStep(null);
                                                }}
                                            >
                                                Cancelar
                                            </button>
                                            <button
                                                type="button"
                                                className={styles.primaryButton}
                                                onClick={() => handleAddStep(tpl.id)}
                                            >
                                                Agregar
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        type="button"
                                        className={styles.addStepButton}
                                        onClick={() => {
                                            setStepError(null);
                                            setShowNewStep(tpl.id);
                                        }}
                                    >
                                        + Agregar paso
                                    </button>
                                )}
                            </div>
                        )}
                    </section>
                ))}
            </div>
        </div>
    );
};

export default TemplatesPage;
