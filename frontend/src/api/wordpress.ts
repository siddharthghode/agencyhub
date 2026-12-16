import { apiClient } from './client'
import type {
  PaginatedResponse,
  WordPressCategory,
  WordPressPage,
  WordPressPost,
  WordPressPostListResponse,
  WordPressPostStatus,
  WordPressSite,
} from '@/types/api'

export interface ConnectWordPressPayload {
  website: string
  site_url: string
  username: string
  application_password: string
}

export interface WriteWordPressPostPayload {
  title: string
  content?: string
  excerpt?: string
  status?: WordPressPostStatus
  categories?: number[]
}

export const wordpressApi = {
  async listSites(params?: { website?: string }): Promise<PaginatedResponse<WordPressSite>> {
    const { data } = await apiClient.get<PaginatedResponse<WordPressSite>>('/wordpress/sites/', {
      params,
    })
    return data
  },

  async connectSite(payload: ConnectWordPressPayload): Promise<WordPressSite> {
    const { data } = await apiClient.post<WordPressSite>('/wordpress/sites/', payload)
    return data
  },

  async verifySite(siteId: string): Promise<WordPressSite> {
    const { data } = await apiClient.post<WordPressSite>(`/wordpress/sites/${siteId}/verify/`)
    return data
  },

  async disconnectSite(siteId: string): Promise<void> {
    await apiClient.post(`/wordpress/sites/${siteId}/disconnect/`)
  },

  async listPosts(
    siteId: string,
    params?: { page?: number; per_page?: number; search?: string; status?: string },
  ): Promise<WordPressPostListResponse> {
    const { data } = await apiClient.get<WordPressPostListResponse>(
      `/wordpress/sites/${siteId}/posts/`,
      { params },
    )
    return data
  },

  async createPost(siteId: string, payload: WriteWordPressPostPayload): Promise<WordPressPost> {
    const { data } = await apiClient.post<WordPressPost>(
      `/wordpress/sites/${siteId}/posts/`,
      payload,
    )
    return data
  },

  async updatePost(
    siteId: string,
    postId: number,
    payload: Partial<WriteWordPressPostPayload>,
  ): Promise<WordPressPost> {
    const { data } = await apiClient.patch<WordPressPost>(
      `/wordpress/sites/${siteId}/posts/${postId}/`,
      payload,
    )
    return data
  },

  async listPages(siteId: string): Promise<{ count: number; results: WordPressPage[] }> {
    const { data } = await apiClient.get<{ count: number; results: WordPressPage[] }>(
      `/wordpress/sites/${siteId}/pages/`,
    )
    return data
  },

  async listCategories(siteId: string): Promise<{ results: WordPressCategory[] }> {
    const { data } = await apiClient.get<{ results: WordPressCategory[] }>(
      `/wordpress/sites/${siteId}/categories/`,
    )
    return data
  },
}
