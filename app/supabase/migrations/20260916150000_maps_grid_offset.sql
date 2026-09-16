alter table public.maps
  add column grid_offset_x_px int not null default 0,
  add column grid_offset_y_px int not null default 0;
