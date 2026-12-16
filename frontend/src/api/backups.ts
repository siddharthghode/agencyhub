import { apiClient } from './client'
import type { Backup, BackupStatus, BackupType, PaginatedResponse } from '@/types/api'

export interface BackupListParams {
  page?: number
  page_size?: number
  search?: string
  backup_type?: BackupType | ''
  status?: BackupStatus | ''
  ordering?: string
}

export const backupsApi = {
  async list(params?: BackupListParams): Promise<PaginatedResponse<Backup>> {
    const { data } = await apiClient.get<PaginatedResponse<Backup>>('/backups/', { params })
    return data
  },
}
