export type BusinessUnit = {
  id: string;
  name: string;
  normalizedName: string;
  category: string;
  aliases: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AppSetting = {
  key: string;
  value: string;
  updatedAt: string;
};
