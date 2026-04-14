const express = require('express');
const { authenticateToken, isAdmin } = require('../middleware/auth');
const router = express.Router();

// Helper function to convert snake_case to camelCase for frontend
const toCamelCase = (data) => {
  if (!data) return data;
  if (Array.isArray(data)) {
    return data.map(item => toCamelCase(item));
  }

  const camelObj = {};
  for (const [key, value] of Object.entries(data)) {
    const camelKey = key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
    // Handle nested arrays (like product_images)
    if (Array.isArray(value)) {
      camelObj[camelKey] = value.map(v => typeof v === 'object' ? toCamelCase(v) : v);
    } else if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
      camelObj[camelKey] = toCamelCase(value);
    } else {
      camelObj[camelKey] = value;
    }
  }
  return camelObj;
};

module.exports = (supabase) => {
  // Fetch all products (public)
  router.get('/', async (req, res) => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select(`
          *,
          product_images(image_url),
          product_sizes(size),
          product_colors(name, name_ar, hex),
          product_tags(tag)
        `);

      if (error) throw error;

      // Transform data with a more robust helper
      const transformedData = data.map(product => ({
        id: product.id,
        name: product.name,
        nameAr: product.name_ar,
        description: product.description,
        descriptionAr: product.description_ar,
        price: product.price,
        originalPrice: product.original_price,
        images: product.product_images?.map(img => img.image_url) || [],
        thumbnail: product.thumbnail,
        category: product.category,
        subcategory: product.subcategory,
        sizes: product.product_sizes?.map(s => s.size) || [],
        colors: product.product_colors?.map(c => ({
          name: c.name,
          nameAr: c.name_ar,
          hex: c.hex
        })) || [],
        inStock: product.in_stock,
        stockQuantity: product.stock_quantity,
        rating: product.rating,
        reviewCount: product.review_count,
        tags: product.product_tags?.map(t => t.tag) || [],
        isNew: product.is_new,
        isBestseller: product.is_bestseller,
        isOnSale: product.is_on_sale,
        createdAt: product.created_at
      }));

      res.json(transformedData);
    } catch (error) {
      res.status(500).json({ message: 'Error fetching products', error: error.message });
    }
  });

  // Create product (admin only)
  router.post('/', authenticateToken, isAdmin, async (req, res) => {
    try {
      const body = req.body;

      // 1. Insert main product
      const productData = {
        name: body.name,
        name_ar: body.nameAr,
        description: body.description,
        description_ar: body.descriptionAr,
        price: body.price,
        original_price: body.originalPrice,
        thumbnail: body.thumbnail,
        category: body.category,
        subcategory: body.subcategory || null,
        in_stock: body.inStock ?? true,
        stock_quantity: body.stockQuantity ?? 0,
        rating: body.rating || 0,
        review_count: body.reviewCount || 0,
        is_new: body.isNew || false,
        is_bestseller: body.isBestseller || false,
        is_on_sale: body.isOnSale || false
      };

      const { data: product, error: productError } = await supabase
        .from('products')
        .insert([productData])
        .select()
        .single();

      if (productError) throw productError;

      const productId = product.id;

      // 2. Parallel insert related data
      const insertTasks = [];

      if (body.images?.length) {
        insertTasks.push(supabase.from('product_images').insert(
          body.images.map(img => ({ product_id: productId, image_url: img }))
        ));
      }

      if (body.sizes?.length) {
        insertTasks.push(supabase.from('product_sizes').insert(
          body.sizes.map(size => ({ product_id: productId, size }))
        ));
      }

      if (body.colors?.length) {
        insertTasks.push(supabase.from('product_colors').insert(
          body.colors.map(color => ({
            product_id: productId,
            name: color.name,
            name_ar: color.nameAr,
            hex: color.hex
          }))
        ));
      }

      if (body.tags?.length) {
        insertTasks.push(supabase.from('product_tags').insert(
          body.tags.map(tag => ({ product_id: productId, tag }))
        ));
      }

      await Promise.all(insertTasks);

      res.status(201).json({
        message: 'Product created successfully',
        productId: productId
      });

    } catch (err) {
      res.status(500).json({ message: 'Error creating product', error: err.message });
    }
  });

  // Update a product (admin only)
  router.put('/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const b = req.body;

      // Whitelist updateable fields to prevent mass assignment
      const updates = {};
      if (b.name !== undefined) updates.name = b.name;
      if (b.nameAr !== undefined) updates.name_ar = b.nameAr;
      if (b.description !== undefined) updates.description = b.description;
      if (b.descriptionAr !== undefined) updates.description_ar = b.descriptionAr;
      if (b.price !== undefined) updates.price = b.price;
      if (b.originalPrice !== undefined) updates.original_price = b.originalPrice;
      if (b.thumbnail !== undefined) updates.thumbnail = b.thumbnail;
      if (b.category !== undefined) updates.category = b.category;
      if (b.subcategory !== undefined) updates.subcategory = b.subcategory;
      if (b.inStock !== undefined) updates.in_stock = b.inStock;
      if (b.stockQuantity !== undefined) updates.stock_quantity = b.stockQuantity;
      if (b.isNew !== undefined) updates.is_new = b.isNew;
      if (b.isBestseller !== undefined) updates.is_bestseller = b.isBestseller;
      if (b.isOnSale !== undefined) updates.is_on_sale = b.isOnSale;

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: 'No valid fields provided for update' });
      }

      const { error } = await supabase
        .from('products')
        .update(updates)
        .eq('id', id);

      if (error) throw error;

      res.json({ message: 'Product updated successfully', id });
    } catch (err) {
      res.status(500).json({ message: 'Error updating product', error: err.message });
    }
  });

  // Delete a product (admin only)
  router.delete('/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { error } = await supabase.from('products').delete().eq('id', id);

      if (error) throw error;

      res.json({ message: 'Product deleted successfully', id });
    } catch (err) {
      res.status(500).json({ message: 'Error deleting product', error: err.message });
    }
  });

  return router;
};
