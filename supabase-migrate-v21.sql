-- v21: Remote Beetle party item (unlocked by the party goals).
-- beetle_uses: scenarios in which the Remote Beetle was used (0-10)
-- read_44d:    Section 44D has been read after the 10th use
alter table campaigns add column if not exists beetle_uses int not null default 0;
alter table campaigns add column if not exists read_44d boolean not null default false;
