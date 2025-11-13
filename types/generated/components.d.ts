import type { Schema, Struct } from '@strapi/strapi';

export interface BlogHeroBanner extends Struct.ComponentSchema {
  collectionName: 'components_blog_hero_banners';
  info: {
    displayName: 'HeroBanner';
    icon: 'gate';
  };
  attributes: {
    description: Schema.Attribute.Text;
    image: Schema.Attribute.Media<'images'>;
    title: Schema.Attribute.String;
  };
}

declare module '@strapi/strapi' {
  export module Public {
    export interface ComponentSchemas {
      'blog.hero-banner': BlogHeroBanner;
    }
  }
}
