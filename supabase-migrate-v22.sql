-- v22: Card enhancements — a character's copy of a card can use a custom
-- (externally edited) image. NULL means the original card image.
alter table character_cards add column if not exists enhanced_image text;
