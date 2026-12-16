import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { wordpressApi } from '@/api/wordpress'
import { Modal } from '@/components/common/Modal'
import { wordPressPostSchema, type WordPressPostFormValues } from '@/schemas'
import type { WordPressCategory, WordPressPost } from '@/types/api'
import { getApiErrorMessage } from '@/utils/format'

interface WordPressPostModalProps {
  open: boolean
  siteId: string
  post: WordPressPost | null
  categories: WordPressCategory[]
  onClose: () => void
}

export function WordPressPostModal({
  open,
  siteId,
  post,
  categories,
  onClose,
}: WordPressPostModalProps) {
  const queryClient = useQueryClient()
  const isEdit = Boolean(post)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<WordPressPostFormValues>({
    resolver: zodResolver(wordPressPostSchema),
    defaultValues: {
      title: '',
      content: '',
      excerpt: '',
      status: 'draft',
      categories: [],
    },
  })

  const selectedCategories = watch('categories')

  useEffect(() => {
    if (post) {
      const normalizedStatus =
        post.status === 'publish' ||
        post.status === 'pending' ||
        post.status === 'private' ||
        post.status === 'draft'
          ? post.status
          : 'draft'
      reset({
        title: post.title,
        content: post.content ?? '',
        excerpt: post.excerpt ?? '',
        status: normalizedStatus,
        categories: post.categories ?? [],
      })
    } else {
      reset({
        title: '',
        content: '',
        excerpt: '',
        status: 'draft',
        categories: [],
      })
    }
  }, [post, open, reset])

  const mutation = useMutation({
    mutationFn: (values: WordPressPostFormValues) =>
      isEdit && post
        ? wordpressApi.updatePost(siteId, post.id, values)
        : wordpressApi.createPost(siteId, values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wordpress', 'posts', siteId] })
      toast.success(isEdit ? 'WordPress post updated.' : 'WordPress post created.')
      onClose()
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save WordPress post.')),
  })

  const toggleCategory = (catId: number) => {
    if (selectedCategories.includes(catId)) {
      setValue(
        'categories',
        selectedCategories.filter((id) => id !== catId),
      )
    } else {
      setValue('categories', [...selectedCategories, catId])
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit WordPress Post' : 'Create WordPress Post'}
      description="Changes are published directly to the connected WordPress REST API."
      maxWidthClass="max-w-2xl"
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
        noValidate
      >
        <div>
          <label htmlFor="wp_post_title" className="block text-xs font-medium text-slate-700">
            Title *
          </label>
          <input
            id="wp_post_title"
            {...register('title')}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="wp_post_status" className="block text-xs font-medium text-slate-700">
              Status
            </label>
            <select
              id="wp_post_status"
              {...register('status')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="draft">Draft</option>
              <option value="publish">Published</option>
              <option value="pending">Pending Review</option>
              <option value="private">Private</option>
            </select>
          </div>
          <div>
            <span className="block text-xs font-medium text-slate-700">Categories</span>
            {categories.length === 0 ? (
              <p className="mt-2 text-xs text-slate-400">No categories loaded</p>
            ) : (
              <div className="mt-1.5 flex max-h-24 flex-wrap gap-2 overflow-y-auto rounded-lg border border-slate-200 p-2">
                {categories.map((cat) => (
                  <label key={cat.id} className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(cat.id)}
                      onChange={() => toggleCategory(cat.id)}
                      className="h-3.5 w-3.5 rounded border-slate-300"
                    />
                    {cat.name}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="wp_post_excerpt" className="block text-xs font-medium text-slate-700">
            Excerpt
          </label>
          <textarea
            id="wp_post_excerpt"
            rows={2}
            {...register('excerpt')}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="wp_post_content" className="block text-xs font-medium text-slate-700">
            Content
          </label>
          <textarea
            id="wp_post_content"
            rows={6}
            {...register('content')}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {mutation.isPending ? 'Saving...' : isEdit ? 'Update Post' : 'Create Post'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
