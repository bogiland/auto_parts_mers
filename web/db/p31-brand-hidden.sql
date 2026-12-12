-- П31: бренд можно снять с витрины без удаления строки (откат тестовых записей «без удаления»).
ALTER TABLE ref_brands ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
