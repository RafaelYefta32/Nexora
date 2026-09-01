package controllers

import (
	// "time"
	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"net/http"
	"github.com/gin-gonic/gin"
)

// get all tags for "Tags" page for authenticated user (for testing only)
func GetTags(c *gin.Context){
	var tags []models.Tag

	userID := c.Query("user_id")

    if userID == "" {
        c.JSON(http.StatusBadRequest, gin.H{
            "error": "user_id wajib diisi",
        })
        return
    }

	if err := config.DB.Find(&tags, "user_id = ?", userID).Error; err != nil{
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"tags": tags})
}

func GetTagbyId(c *gin.Context){
	var tag models.Tag
	paramsId := c.Param("id")

	if tagData := config.DB.First(&tag, "id = ?", paramsId).Error; tagData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Folder tidak ditemukan",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"tag": tag,
	})
}

// add new tag data
func CreateTag(c *gin.Context){

	var tag models.Tag

	if err := c.ShouldBindJSON(&tag); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := config.DB.Create(&tag).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}
	
	c.JSON(http.StatusCreated, gin.H{
		"message": "Tag berhasil dibuat",
		"tag":    tag,
	})
}

// delete tag permanently
func DeleteTag(c *gin.Context){
	var tag models.Tag
	paramsId := c.Param("id")

	if tagData := config.DB.First(&tag, "id = ?", paramsId).Error; tagData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Note tidak ditemukan",
		})
		return
	}

	config.DB.Unscoped().Delete(&tag)
	c.JSON(http.StatusOK, gin.H{
		"message": "Tag berhasil dihapus",
	})
}