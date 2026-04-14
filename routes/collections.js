const express = require('express');
const { authenticateToken, isAdmin } = require('../middleware/auth');
const router = express.Router();

module.exports = (supabase) => {
  // Helper function to convert snake_case to camelCase
  const toCamelCase = (data) => {
    if (!data) return data;
    if (Array.isArray(data)) {
      return data.map(item => toCamelCase(item));
    }
    return {
      id: data.id,
      name: data.name,
      nameAr: data.name_ar,
      image: data.image,
      href: data.href,
      productCount: data.product_count
    };
  };

  // Fetch all collections (public)
  router.get('/', async (req, res) => {
    try {
      const { data, error } = await supabase
        .from('collections')
        .select('*');
      
      if (error) throw error;
      
      res.json(toCamelCase(data));
    } catch (error) {
      res.status(500).json({ message: 'Error fetching collections', error: error.message });
    }
  });

  // Add a new collection (admin only)
  router.post('/', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { name, nameAr, image, href, productCount } = req.body;
      
      const collectionData = {
        name,
        name_ar: nameAr,
        image,
        href,
        product_count: productCount || 0
      };
      
      const { data, error } = await supabase
        .from('collections')
        .insert([collectionData])
        .select()
        .single();
      
      if (error) throw error;
      
      res.status(201).json(toCamelCase(data));
    } catch (error) {
      res.status(500).json({ message: 'Error creating collection', error: error.message });
    }
  });

  // Update a collection (admin only)
  router.put('/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { name, nameAr, image, href, productCount } = req.body;
      
      const updates = {};
      if (name !== undefined) updates.name = name;
      if (nameAr !== undefined) updates.name_ar = nameAr;
      if (image !== undefined) updates.image = image;
      if (href !== undefined) updates.href = href;
      if (productCount !== undefined) updates.product_count = productCount;
      
      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: 'No valid fields provided for update' });
      }

      const { data, error } = await supabase
        .from('collections')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      
      if (error) throw error;
      
      res.json(toCamelCase(data));
    } catch (error) {
      res.status(500).json({ message: 'Error updating collection', error: error.message });
    }
  });

  // Delete a collection (admin only)
  router.delete('/:id', authenticateToken, isAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { error } = await supabase
        .from('collections')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      
      res.json({ message: 'Collection deleted successfully', id });
    } catch (error) {
      res.status(500).json({ message: 'Error deleting collection', error: error.message });
    }
  });

  return router;
};