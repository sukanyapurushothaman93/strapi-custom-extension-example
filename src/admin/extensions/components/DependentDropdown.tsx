import React, { useEffect, useRef, useState } from 'react';
import {
    Box,
    Field,
    SingleSelect,
    SingleSelectOption,
    Combobox,
    ComboboxOption,
    Tag,
    Typography,
} from '@strapi/design-system';

type Category = { id: number; name: string };
type BlogDetails = {
    id: number;
    slug?: string;
    title: string;
    published_date?: string | null;
    content?: any;
};

type Value = {
    blogCategory: Category | null;
    blogDetails: BlogDetails[];
} | null;

type Props = {
    name?: string;
    value?: Value;
    onChange?: (e: { target: { name: string; value: any; type?: string } }) => void;
    disabled?: boolean;
    required?: boolean;
    error?: string;
};

export default function DependentDropdown({
    name = 'dependent-dropdown',
    value,
    onChange,
    disabled = false,
    required = false,
    error,
}: Props) {
    const [categories, setCategories] = useState<Category[]>([]);
    const [blogs, setBlogs] = useState<BlogDetails[]>([]);
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [loadingCategories, setLoadingCategories] = useState(false);
    const [loadingBlogs, setLoadingBlogs] = useState(false);


    // Local reference for debounce timer (for search input)
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    // Local reference for AbortController (to cancel in-flight blog requests)
    const abortControllerRef = useRef<AbortController | null>(null);

    // Ensure consistent shape
    const currentValue: Value = value || { blogCategory: null, blogDetails: [] };
    const selectedCategoryId = currentValue.blogCategory?.id ?? null;

    // Local selected category so the UI can react immediately when the user
    // chooses a category, without waiting for the parent to pass the updated
    // `value` prop back in.
    const [selectedCategoryLocal, setSelectedCategoryLocal] = useState<number | null>(selectedCategoryId);

    // Keep local selection in sync when the external `value` changes.
    useEffect(() => {
        setSelectedCategoryLocal(selectedCategoryId);
    }, [selectedCategoryId]);

    // ---------------- fetch categories ----------------
    useEffect(() => {
        const load = async () => {
            setLoadingCategories(true);
            try {
                const res = await fetch('/api/categories?pagination[pageSize]=30', {
                    credentials: 'same-origin',
                });
                const body: any = await res.json();
                const data = body.data || [];
                setCategories(
                    data.map((d: any) => ({
                        id: d.id,
                        name: d.name,
                    }))
                );
            } catch (err) {
                console.error('Error fetching categories', err);
            } finally {
                setLoadingCategories(false);
            }
        };

        load();

        // initialize empty value in Strapi if not present (keeps shape predictable)
        if (!value && onChange) {
            onChange({ target: { name, value: { blogCategory: null, blogDetails: [] }, type: 'json' } });
        }
        // Cleanup function for category fetch
        return () => {
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ---------------- fetch blogs helper (with AbortController) ----------------
    const fetchBlogs = async (categoryId?: number | null, search?: string) => {
        // Cancel previous request if still running
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        const controller = new AbortController();
        abortControllerRef.current = controller;

        setLoadingBlogs(true);

        try {
            const params = new URLSearchParams();
            params.append('pagination[pageSize]', '20');

            if (categoryId) {
                params.append('filters[categories][id][$eq]', String(categoryId));
            }

            // search across title (case-insensitive)
            if (search && search.trim().length >= 3) {
                const words = search.trim().split(/\s+/).filter(Boolean);
                words.forEach((w, i) => {
                    params.append(`filters[$or][${i}][title][$containsi]`, w);
                });
            }

            const url = `/api/blogs?${params.toString()}`;
            const res = await fetch(url, {
                credentials: 'same-origin',
                signal: controller.signal,
            });

            if (!res.ok) throw new Error(`Failed to fetch blogs: ${res.status}`);

            const body: any = await res.json();
            const data = body.data || [];
            // Normalize response
            const parsed = data.map((b: any) => {
                return {
                    id: b.id,
                    slug: b.slug ?? '',
                    title: b.title,
                    published_date: b.published_date ?? null,
                    content: b.content ?? null
                } as BlogDetails;
            });
            // Update only if request not aborted
            if (!controller.signal.aborted) {
                setBlogs(parsed);
            }

        } catch (err: any) {
            if (err.name !== 'AbortError') {
                console.error('Error fetching blogs:', err);
                if (!controller.signal.aborted) setBlogs([]);
            }
        } finally {
            // Ensure loading only turns off if not aborted
            if (!controller.signal.aborted) {
                setLoadingBlogs(false);
            }
        }
    };


    // load blogs when category changes (initial load). Use the local selection so
    // the UI reacts immediately to user actions (no waiting on parent prop updates).
    useEffect(() => {
        if (selectedCategoryLocal) {
            fetchBlogs(selectedCategoryLocal);
        } else {
            // Also ensure to cancel any pending blog requests when clearing the category
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
                abortControllerRef.current = null;
            }
            setBlogs([]);
        }
        // Cleanup on unmount or dependency change
        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
                abortControllerRef.current = null;
            }
        };
    }, [selectedCategoryLocal]);

    // ---------------- category change handler ----------------
    const handleCategoryChange = (val: string | null) => {
        const catId = val ? Number(val) : null;
        const selected = categories.find((c) => c.id === catId) || null;
        // Clear blog details when category changes to maintain logical consistency
        const newValue: Value = { blogCategory: selected, blogDetails: [] };
        onChange?.({ target: { name, value: newValue, type: 'json' } });

        // Update local selection immediately so the combobox and fetch react now
        setSelectedCategoryLocal(catId);

        // fetchBlogs will be called by the effect when selectedCategoryLocal changes
        // clear search input and results
        setSearchTerm('');
    };

    // ---------------- debounced input handler ----------------
    const debouncedFetch = (input: string) => {
        if (debounceTimer.current) {
            clearTimeout(debounceTimer.current);
        }
        debounceTimer.current = setTimeout(() => {
            const catId = selectedCategoryLocal ?? currentValue.blogCategory?.id ?? null;
            // if empty -> just load category default list; else search if >=3 chars
            if (input.length === 0) {
                fetchBlogs(catId);
            } else if (input.length >= 3) {
                fetchBlogs(catId, input);
            }
        }, 400);
    };

    // ---------------- handle selecting a blog from combobox (single select action -> tag) ----------------
    const handleBlogSelect = async (val: string | null) => {
        if (!val) return;
        const id = Number(val);
        if (!id) return;

        // dedupe: don't add if already present (Cache check)
        if (currentValue?.blogDetails?.some((b) => b.id === id)) {
            setSearchTerm('');
            setBlogs([]); // collapse
            return;
        }

        try {
            // Fetch one blog (No AbortController needed here as this is a single, user-initiated action)
            const res = await fetch(`/api/blogs?filters[id][$eq]=${id}&pagination[pageSize]=1`, {
                credentials: 'same-origin',
            });
            const body: any = await res.json();
            const arr = Array.isArray(body.data) ? body.data : body.data ? [body.data] : [];
            const item = arr[0] ?? null;
            if (!item) {
                setSearchTerm('');
                setBlogs([]);
                return;
            }

            const blogObj = item.id ? item : item.data ? item.data : item;
            const newBlog: BlogDetails = {
                id: blogObj.id,
                slug: blogObj.slug ?? '',
                title: blogObj.title ?? '',
                published_date: blogObj.published_date ?? null,
                content: blogObj.content ?? null,
            };

            const updated = {
                blogCategory: currentValue.blogCategory,
                blogDetails: [...(currentValue.blogDetails || []), newBlog],
            };
            onChange?.({ target: { name, value: updated, type: 'json' } });

            // clear search input but keep dropdown options — remove only the
            // selected blog from the list so the user can continue selecting
            // others without losing context.
            setSearchTerm('');
            setBlogs((prev) => prev.filter((b) => b.id !== newBlog.id));
        } catch (err) {
            console.error('Failed to fetch blog details', err);
        }
    };

    // ---------------- remove tag ----------------
    const handleRemoveBlog = (id: number) => {
        const filtered = (currentValue.blogDetails || []).filter((b) => b.id !== id);
        const newValue: Value = { blogCategory: currentValue.blogCategory, blogDetails: filtered };
        onChange?.({ target: { name, value: newValue, type: 'json' } });

        // After removing a blog tag, refresh the dropdown options from the server
        // so previously hidden items (or items removed from local cache) reappear.
        // Use the current searchTerm if it's long enough, otherwise load the
        // default list for the selected category.
        const catId = selectedCategoryLocal ?? currentValue.blogCategory?.id ?? null;
        const search = searchTerm && searchTerm.trim().length >= 3 ? searchTerm.trim() : undefined;
        fetchBlogs(catId, search);
    };

    // ---------------- UI ----------------
    return (
        <Field.Root name={name} error={error} required={required}>
            <Field.Label>Blog Selector</Field.Label>

            <Box padding={4} background="neutral0" hasRadius>
                {/* Category select */}
                <Box marginBottom={4}>
                    <Field.Root name={`${name}-category`}>
                        <Field.Label>Category</Field.Label>
                        <SingleSelect
                            id="category-select"
                            placeholder={loadingCategories ? 'Loading...' : 'Select category'}
                            clearLabel="Clear"
                            onClear={() => handleCategoryChange('')}
                            value={selectedCategoryId ? String(selectedCategoryId) : ''}
                            onChange={(v: string | number) => handleCategoryChange(String(v))}
                            disabled={disabled || loadingCategories}
                            aria-label="Category"
                        >
                            {categories.map((c) => (
                                <SingleSelectOption key={c.id} value={String(c.id)}>
                                    {c.name}
                                </SingleSelectOption>
                            ))}
                        </SingleSelect>
                    </Field.Root>
                </Box>

                {/* Search combobox */}
                <Box marginBottom={4}>
                    <Field.Root name={`${name}-blogs`}>
                        <Field.Label>Search blogs</Field.Label>
                        <Combobox
                            placeholder={loadingBlogs ? 'Loading blogs...' : 'Type 3+ characters to search'}
                            // Use `textValue` to control the input text (this keeps the
                            // selected `value` separate from the typed text).
                            textValue={searchTerm}
                            // Disable the Combobox's built-in client-side filtering so
                            // the list shown comes directly from the server results.
                            filterValue={''}
                            onInputChange={(e: any) => {
                                const val = e?.target?.value ?? '';
                                setSearchTerm(val);
                                debouncedFetch(val);
                            }}
                            onChange={(v) => handleBlogSelect(v)}
                            loading={loadingBlogs}
                            // Use the local selected category so the combobox enables
                            // immediately when the user picks a category.
                            disabled={!selectedCategoryLocal || disabled}
                            aria-label="Search blogs"
                        >
                            {(() => {
                                if (loadingBlogs) return null;

                                // Exclude already selected blogs from the dropdown
                                const selectedIds = new Set((currentValue?.blogDetails || []).map((d) => d.id));
                                const available = blogs.filter((b) => !selectedIds.has(b.id));

                                if (available.length > 0) {
                                    return available.map((b) => (
                                        <ComboboxOption key={b.id} value={String(b.id)}>
                                            {b.title}
                                        </ComboboxOption>
                                    ));
                                }

                                // When user typed 3+ chars but nothing available, show no results
                                if (searchTerm.trim().length >= 3) {
                                    return (
                                        <ComboboxOption value="" disabled>
                                            No results found
                                        </ComboboxOption>
                                    );
                                }

                                return null;
                            })()}
                        </Combobox>


                    </Field.Root>
                </Box>

                {/* Selected tags */}
                <Box>
                    <Typography variant="pi" fontWeight="bold" style={{ marginBottom: 8 }}>
                        Selected Blogs
                    </Typography>
                    <Box style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {(currentValue.blogDetails || [])
                            .filter((b) => b?.id)
                            .map((b) => (
                                <Tag key={`blog-${b.id}`} onClick={() => handleRemoveBlog(b.id)} icon={''}>
                                    {b.title}
                                </Tag>
                            ))}
                        {(currentValue.blogDetails || []).length === 0 && (
                            <Typography variant="pi" textColor="neutral500">
                                No blogs selected yet.
                            </Typography>
                        )}
                    </Box>
                </Box>
            </Box>

            <Field.Error />
            <Field.Hint />
        </Field.Root>
    );
}