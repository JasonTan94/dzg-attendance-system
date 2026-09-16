-- Tests for 0009: uniform sizes.
do $$
declare v text;
begin
  select jsonb_array_length(value)::text into v from app_settings where key='uniform_sizes';
  perform pg_temp.check('10 uniform sizes defined', v, '10');

  perform pg_temp.check('adult L is valid',   public.uniform_size_is_valid('L')::text,   'true');
  perform pg_temp.check('child K6 is valid',  public.uniform_size_is_valid('K6')::text,  'true');
  perform pg_temp.check('null is allowed',    public.uniform_size_is_valid(null)::text,  'true');
  perform pg_temp.check('XXXL is rejected',   public.uniform_size_is_valid('XXXL')::text,'false');

  select count(*)::text into v from information_schema.columns
   where table_name='registrations' and column_name='uniform_size';
  perform pg_temp.check('registrations.uniform_size exists', v, '1');
end $$;
