export interface SettingRecord<T = unknown> {
  id?: string;
  key: string;
  value: T;
  updatedAt?: Date | null;
}
