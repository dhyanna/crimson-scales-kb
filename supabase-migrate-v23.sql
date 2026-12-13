-- v23: Card enhancements — admin (CM) uploads an externally edited image for a
-- class card (e.g. with enhancement stickers); it replaces the card's image
-- everywhere in the app. No row means the original card image.
create table if not exists class_card_images (
  class_id   text not null,
  card_id    text not null,
  image_url  text not null,
  updated_at timestamptz not null default now(),
  primary key (class_id, card_id)
);
